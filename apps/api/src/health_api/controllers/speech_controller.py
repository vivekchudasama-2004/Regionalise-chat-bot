from fastapi import UploadFile, File, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from health_api.services.speech.stt import transcribe_audio
from health_api.services.speech.tts import generate_speech_async
import re
import os
import tempfile

# Sentence splitting includes the Devanagari danda (।) for Hindi text.
_SENTENCE_RE = re.compile(r"(?<=[.!?।])\s+")
_MAX_TTS_CHUNKS = 20

# WHY launch-checklist §6: bound + allowlist STT uploads (never trust ext/MIME).
MAX_STT_BYTES = 10 * 1024 * 1024
_ALLOWED_STT_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac"}


class TTSRequest(BaseModel):
    """Single-shot TTS body: text capped at 4000 chars (gTTS/network cost bound)."""
    text: str = Field(..., min_length=1, max_length=4000)
    language: str = "en-in"

    @field_validator("text")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("text must not be empty")
        return v


class TTSChunksRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    language: str = "en-in"

    @field_validator("text")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("text must not be empty")
        return v


async def speech_to_text(file: UploadFile = File(...), language: str = "en-in"):
    """
    Convert uploaded audio file to text.
    Uses a random tempfile (never client-controlled paths).
    """
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in _ALLOWED_STT_EXTS:
        raise HTTPException(status_code=400, detail="Unsupported audio type")

    fd, temp_path = tempfile.mkstemp(prefix="stt_", suffix=ext)
    os.close(fd)
    try:
        # Bound the upload: stream with a byte cap instead of unbounded copy.
        remaining = MAX_STT_BYTES + 1
        with open(temp_path, "wb") as buffer:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                remaining -= len(chunk)
                if remaining <= 0:
                    raise HTTPException(status_code=413, detail="Audio too large (max 10MB)")
                buffer.write(chunk)

        # ffmpeg subprocess + network recognition are blocking â€” offload them
        text = await run_in_threadpool(transcribe_audio, temp_path, language)
        return {"text": text}

    except Exception as e:
        print(f"STT Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to transcribe audio")
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError:
                pass

async def text_to_speech(payload: TTSRequest):
    """
    Convert text to audio file (async for faster response).
    Body is a Pydantic schema (text 1..4000) so oversized prompts are
    rejected with 422 before any gTTS/network spend.
    """
    try:
        file_path = await generate_speech_async(payload.text, payload.language)
        return FileResponse(file_path, media_type="audio/mpeg", filename="speech.mp3")
    except Exception as e:
        print(f"TTS Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate speech")


async def text_to_speech_chunks(payload: TTSChunksRequest):
    """Sentence-by-sentence TTS ("streaming" playback).

    Splits the answer into sentences and generates one mp3 per sentence,
    returning ordered URLs. The client starts playing chunk 1 while the rest
    are still downloading — perceived latency drops from full-answer TTS time
    to roughly one sentence of it.

    Response: {"chunks": ["/static/audio/tts_<hex>.mp3", ...]}
    (URLs are relative to the API origin; /static/audio is mounted in main.py.)
    """
    import asyncio

    text = payload.text.strip()
    sentences = [s.strip() for s in _SENTENCE_RE.split(text) if s.strip()]

    if not sentences:
        raise HTTPException(status_code=400, detail="No speakable content")

    # Group into at most _MAX_TTS_CHUNKS pieces so very long answers don't
    # spawn dozens of gTTS calls.
    if len(sentences) > _MAX_TTS_CHUNKS:
        per = -(-len(sentences) // _MAX_TTS_CHUNKS)  # ceil division
        grouped = [" ".join(sentences[i:i + per]) for i in range(0, len(sentences), per)]
        sentences = grouped

    # Generate chunks concurrently (gTTS is network-bound; the shared executor
    # caps parallelism at 3 workers inside generate_speech_async).
    try:
        paths = await asyncio.gather(
            *(generate_speech_async(s, payload.language) for s in sentences)
        )
    except Exception as e:
        print(f"TTS chunks Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate speech")

    return {
        "chunks": [f"/static/audio/{os.path.basename(p)}" for p in paths],
        "count": len(paths),
    }