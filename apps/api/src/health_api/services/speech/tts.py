"""gTTS text-to-speech with an async wrapper."""
import asyncio
import os
import uuid
from concurrent.futures import ThreadPoolExecutor

from gtts import gTTS

# Thread pool for async TTS
_tts_executor = ThreadPoolExecutor(max_workers=3)

# Map full locale codes to gTTS language codes (ISO 639-1)
_LANG_MAP = {
    "en-IN": "en",
    "en-US": "en",
    "hi-IN": "hi",
    "ta-IN": "ta",
    "te-IN": "te",
    "bn-IN": "bn",
    "kn-IN": "kn",
    "ml-IN": "ml",
    "mr-IN": "mr",
    "gu-IN": "gu",
}


def _resolve_gtts_lang(lang_code: str) -> str:
    gtts_lang = _LANG_MAP.get(lang_code)
    if not gtts_lang:
        for k, v in _LANG_MAP.items():
            if k.lower() == lang_code.lower():
                gtts_lang = v
                break
    if not gtts_lang:
        gtts_lang = lang_code.split("-")[0] if "-" in lang_code else "en"
    return gtts_lang


def generate_speech(text: str, lang_code: str = "en") -> str:
    """Generate TTS audio using gTTS. Returns the absolute mp3 path."""
    gtts_lang = _resolve_gtts_lang(lang_code)

    print(f"Generating speech for: '{text[:20]}...' in '{gtts_lang}'")

    try:
        tts = gTTS(text=text, lang=gtts_lang, slow=False)

        static_dir = os.path.join(os.getcwd(), "static", "audio")
        if not os.path.exists(static_dir):
            os.makedirs(static_dir)

        filename = f"tts_{uuid.uuid4().hex}.mp3"
        file_path = os.path.join(static_dir, filename)

        tts.save(file_path)
        print(f"Saved TTS to: {file_path}")
        return file_path

    except Exception as e:
        print(f"Error in generate_speech: {e}")
        raise


async def generate_speech_async(text: str, lang_code: str = "en") -> str:
    """Async version of generate_speech — runs TTS in a thread pool."""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(_tts_executor, generate_speech, text, lang_code)
