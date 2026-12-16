"""On-demand, answer-only narration using ElevenLabs' streaming MP3 endpoint."""
import asyncio
import hmac
import json
import logging
import re

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from ..services.speech import MAX_ANSWER_LENGTH, MAX_SPOKEN_LENGTH, settings, speech_metadata, spoken_text
from ..usage import limiter, visitor_key

router = APIRouter()
logger = logging.getLogger(__name__)
UNAVAILABLE = "Buddy’s voice is temporarily unavailable. Try the browser voice."


class SpeechRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=MAX_ANSWER_LENGTH)
    signature: str = Field(pattern="^[0-9a-f]{64}$")


@router.post("/speech")
async def read_answer(payload: SpeechRequest, request: Request):
    key, voice, model = settings()
    if not key or not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", voice):
        raise HTTPException(503, UNAVAILABLE)
    expected = speech_metadata(payload.text).get("speech_signature", "")
    if not hmac.compare_digest(payload.signature, expected):
        raise HTTPException(403, "This answer is available with the browser voice only.")
    text = spoken_text(payload.text)
    if not text or len(text) > MAX_SPOKEN_LENGTH:
        raise HTTPException(422, "Use the browser voice for this answer.")
    await limiter.reserve_speech(visitor_key(request), len(text))

    client = httpx.AsyncClient(timeout=httpx.Timeout(15, connect=5))
    try:
        req = client.build_request(
            "POST", f"https://api.elevenlabs.io/v1/text-to-speech/{voice}/stream",
            params={"output_format": "mp3_44100_128"},
            headers={"xi-api-key": key, "Accept": "audio/mpeg"},
            json={"text": text, "model_id": model},
        )
        async with asyncio.timeout(20):
            response = await client.send(req, stream=True)
        if response.status_code != 200 or not response.headers.get("content-type", "").startswith("audio/"):
            # Log the provider category only. Never log answer text or API diagnostics.
            category = "unknown"
            if response.status_code >= 400:
                try:
                    detail = json.loads(await response.aread()).get("detail")
                    code = detail.get("status") if isinstance(detail, dict) else None
                    if code in ("quota_exceeded", "voice_not_found", "model_not_found", "invalid_api_key",
                                "missing_permissions", "payment_required", "detected_unusual_activity",
                                "invalid_voice_id", "invalid_model_id", "rate_limit_exceeded"):
                        category = code
                except (ValueError, AttributeError):
                    pass
            logger.warning("Voice provider rejected playback (HTTP %s, %s)", response.status_code, category)
            await response.aclose()
            raise HTTPException(503, UNAVAILABLE)
    except (httpx.HTTPError, TimeoutError) as exc:
        await client.aclose()
        logger.warning("Voice connection failed (%s)", type(exc).__name__)
        raise HTTPException(503, UNAVAILABLE) from exc
    except BaseException:
        await client.aclose()
        raise

    async def audio():
        try:
            async with asyncio.timeout(60):
                async for chunk in response.aiter_bytes():
                    yield chunk
        finally:
            await response.aclose()
            await client.aclose()

    return StreamingResponse(audio(), media_type="audio/mpeg",
                             headers={"Cache-Control": "private, no-store", "X-Accel-Buffering": "no"})
