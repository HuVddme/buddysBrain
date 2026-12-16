"""Sign only completed answers. Voice credentials never enter the client."""
import hmac
import os
import re

MAX_ANSWER_LENGTH = 6000
MAX_SPOKEN_LENGTH = 2000
JESSICA_ID = "cgSgspJ2msm6clMCkdW9"


def settings():
    return (
        os.getenv("ELEVENLABS_API_KEY", "").strip(),
        os.getenv("ELEVENLABS_VOICE_ID", "").strip() or JESSICA_ID,
        os.getenv("ELEVENLABS_MODEL_ID", "").strip() or "eleven_v4_turbo",
    )


def speech_metadata(answer):
    key, voice, model = settings()
    if not key or not answer or len(answer) > MAX_ANSWER_LENGTH:
        return {}
    # Bind the proof to the selected voice as well as the exact unmodified answer.
    # Changing credentials or voices invalidates old proofs without a database lookup.
    payload = f"buddy:read-aloud:v1\0{voice}\0{model}\0{answer}".encode()
    return {
        "speech_signature": hmac.digest(key.encode(), payload, "sha256").hex(),
        "speech_voice": "Jessica" if voice == JESSICA_ID else "Buddy",
    }


def spoken_text(answer):
    """Keep link labels, prose and arithmetic. Skip citations, URLs and code blocks."""
    text = re.sub(r"(?s)\x60\x60\x60.*?(?:\x60\x60\x60|$)", " ", answer)
    text = re.sub(r"\[P\d+(?:[\s,;:·–—-][^\]\n]*)?\]", "", text)
    text = re.sub(r"!?\[([^\]\n]+)\]\(https?://[^)\n]*\)", r"\1", text)
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"(?m)^[ \t]*(?:#{1,6}|[-*+>])\s+", "", text)
    text = re.sub(r"(\*\*|__|\*|_)(\S[^\n]*?)\1", r"\2", text)
    text = re.sub(r"\s+([.,!?;:])", r"\1", text.replace(chr(96), ""))
    return " ".join(text.split())
