from fastapi import APIRouter, UploadFile, File, HTTPException, Body
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from health_api.services.speech.stt import transcribe_audio
from health_api.services.speech.tts import generate_speech_async
import shutil
import os
import tempfile

router = APIRouter()

@router.post("/stt")
async def speech_to_text(file: UploadFile = File(...), language: str = "en-in"):
    """
    Convert uploaded audio file to text.
    Uses a random tempfile (never client-controlled paths).
    """
    ext = os.path.splitext(file.filename or "")[1].lower()
    if not ext or not ext.isalnum() or len(ext) > 6:
        ext = ".wav"

    fd, temp_path = tempfile.mkstemp(prefix="stt_", suffix=ext)
    os.close(fd)
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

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

@router.post("/tts")
async def text_to_speech(text: str = Body(..., embed=True), language: str = Body("en-in", embed=True)):
    """
    Convert text to audio file (async for faster response).
    """
    try:
        file_path = await generate_speech_async(text, language)
        return FileResponse(file_path, media_type="audio/mpeg", filename="speech.mp3")
    except Exception as e:
        print(f"TTS Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate speech")
