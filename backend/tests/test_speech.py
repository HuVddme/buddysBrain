import json
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import HTTPException

from app.routes import speech, search
from app.services import answer_stream
from app.services.speech import settings, speech_metadata, spoken_text

TEXT = "A **heap** is a tree [P1, “Notes”]. See [details](https://example.org)."
VOICE = "cgSgspJ2msm6clMCkdW9"


@pytest.fixture
def enabled(monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-voice-secret")
    reserve = AsyncMock()
    monkeypatch.setattr(speech.limiter, "reserve_speech", reserve)
    return reserve


def body(text=TEXT):
    return {"text": text, "signature": speech_metadata(text)["speech_signature"]}


def test_no_key_keeps_chat_and_speech_separate(client):
    assert speech_metadata(TEXT) == {}
    assert client.post("/speech", json={"text": TEXT, "signature": "0"*64}).status_code == 503


def test_answer_signature_is_only_sent_on_completed_answers(enabled, client, monkeypatch):
    async def chunks(*args):
        yield TEXT[:7]
        yield TEXT[7:]

    async def evidence(vector):
        return [], {}

    monkeypatch.setattr(search, "library_evidence", evidence)
    monkeypatch.setattr(search, "summarize_resources", lambda *args: TEXT)
    monkeypatch.setattr(answer_stream, "answer_deltas", chunks)
    response = client.post("/search", json={"query": "Heap?"}, headers={"accept": "text/event-stream"})
    events = [json.loads(e[6:]) for e in response.text.strip().split("\n\n")]
    assert events[-1] == {"type": "done", **speech_metadata(TEXT)}
    assert events[-1]["speech_voice"] == "Jessica"
    assert all("speech_signature" not in e for e in events[:-1])
    assert "test-voice-secret" not in response.text
    assert client.post("/search", json={"query": "Heap?"}).json()["speech_signature"] == body()["signature"]
    enabled.assert_not_awaited()


def test_unauthorized_or_oversized_speech_never_spends_credits(client, enabled, monkeypatch):
    for payload, status in [
        ({**body(), "text": "Different text"}, 403), ({"text": TEXT}, 422),
        ({**body(), "voice_id": "different"}, 422), (body("a"*2001), 422),
        (body("[P1]"), 422),
    ]:
        assert client.post("/speech", json=payload).status_code == status
    current = body()
    monkeypatch.setenv("ELEVENLABS_VOICE_ID", "anotherVoice")
    assert speech_metadata(TEXT)["speech_voice"] == "Buddy"
    assert client.post("/speech", json=current).status_code == 403
    enabled.assert_not_awaited()


def test_stream_only_narration_and_default_voice(client, enabled, monkeypatch):
    requests = []
    async def send(self, req, *, stream):
        requests.append(req)
        assert stream
        return httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=b"ID3-sample")

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    response = client.post("/speech", json=body())
    assert response.content == b"ID3-sample"
    assert response.headers["content-type"] == "audio/mpeg"
    assert "no-store" in response.headers["cache-control"]
    req, = requests
    assert req.url.host == "api.elevenlabs.io"
    assert req.url.path == f"/v1/text-to-speech/{VOICE}/stream"
    assert req.headers["xi-api-key"] == settings()[0]
    assert json.loads(req.content) == {"text": "A heap is a tree. See details.", "model_id": "eleven_v4_turbo"}
    assert enabled.await_args.args[1] == len("A heap is a tree. See details.")
    assert spoken_text("## Notes\n- **Yes** [P1, P2].") == "Notes Yes."


@pytest.mark.parametrize("status", [401, 403, 429, 500, 200, None])
def test_provider_errors_are_generic_and_no_retries(client, enabled, monkeypatch, status):
    send = AsyncMock(return_value=httpx.Response(status or 500, json={"detail": "private provider diagnostic"}))
    if status is None:
        send.side_effect = httpx.ReadTimeout("private provider diagnostic")
    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    response = client.post("/speech", json=body())
    assert response.status_code == 503
    assert "private" not in response.text and "test-voice-secret" not in response.text
    assert send.await_count == 1


def test_speech_limit_precedes_provider_request(client, enabled, monkeypatch):
    enabled.side_effect = HTTPException(429, "Voice allowance reached.")
    send = AsyncMock()
    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    assert client.post("/speech", json=body()).status_code == 429
    send.assert_not_called()
