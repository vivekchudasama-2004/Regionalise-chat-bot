"""gTTS text-to-speech with an async wrapper."""
import asyncio
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

from gtts import gTTS

# Thread pool for async TTS
_tts_executor = ThreadPoolExecutor(max_workers=3)

# TTS output retention: chunk mp3s are served by URL for playback, then
# orphaned. Without cleanup the static/audio dir grows unbounded (disk-fill
# DoS). Files older than the TTL are purged opportunistically on every
# generation; the survivors are capped so a burst can't pile up either.
TTS_FILE_TTL_SECONDS = 3600  # 1h — far beyond any playback session
TTS_MAX_RETAINED_FILES = 200


def _static_dir() -> str:
    static_dir = os.path.join(os.getcwd(), "static", "audio")
    os.makedirs(static_dir, exist_ok=True)
    return static_dir


def purge_stale_tts_files(static_dir: str | None = None) -> int:
    """Delete tts_*.mp3 files older than the TTL; cap total retained.

    Returns the number of files removed. Never raises — cleanup must not
    break generation. Only touches our own tts_*.mp3 filename pattern.
    """
    try:
        directory = static_dir or _static_dir()
        now = time.time()
        removed = 0
        candidates: list[tuple[float, str]] = []
        for name in os.listdir(directory):
            if not (name.startswith("tts_") and name.endswith(".mp3")):
                continue
            path = os.path.join(directory, name)
            try:
                mtime = os.path.getmtime(path)
            except OSError:
                continue
            if now - mtime > TTS_FILE_TTL_SECONDS:
                try:
                    os.remove(path)
                    removed += 1
                except OSError:
                    pass
            else:
                candidates.append((mtime, path))
        # Cap survivors: drop oldest beyond the retention limit.
        candidates.sort()
        overflow = len(candidates) - TTS_MAX_RETAINED_FILES
        for _, path in candidates[: max(overflow, 0)]:
            try:
                os.remove(path)
                removed += 1
            except OSError:
                pass
        return removed
    except Exception:
        return 0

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
        # Opportunistic retention sweep so orphaned chunk mp3s can't fill disk.
        purge_stale_tts_files()

        tts = gTTS(text=text, lang=gtts_lang, slow=False)

        static_dir = _static_dir()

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
