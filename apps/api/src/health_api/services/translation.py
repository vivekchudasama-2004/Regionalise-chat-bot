"""Single translation implementation for the whole API.

Chat answers are always generated in ENGLISH (one prompt path, consistent
grounding/citations), then translated once at the end via deep-translator.
This replaces per-prompt "Respond in {language}" instructions, which each
model followed with varying quality — and sometimes broke citations.

deep_translator GoogleTranslator locale codes differ from UI locales
("en-in" → "en", "hi-IN" → "hi"), hence the mapping.
"""
import re

from deep_translator import GoogleTranslator

# Full locale (case-insensitive) → Google Translator code.
_LOCALE_MAP = {
    "en-in": "en",
    "en-us": "en",
    "hi-in": "hi",
    "ta-in": "ta",
    "te-in": "te",
    "bn-in": "bn",
    "kn-in": "kn",
    "ml-in": "ml",
    "mr-in": "mr",
    "gu-in": "gu",
}

_GOOGLE_LANGS = {"en", "hi", "ta", "te", "bn", "kn", "ml", "mr", "gu"}

# GoogleTranslator hard-caps a single request at 5000 chars.
_MAX_CHUNK = 4500

_ENGLISH_CODES = {"en-in", "en-us", "en"}


def is_english(lang_code: str | None) -> bool:
    return not lang_code or lang_code.strip().lower() in _ENGLISH_CODES


def _resolve_google_lang(lang_code: str) -> str:
    normalized = (lang_code or "").strip().lower()
    mapped = _LOCALE_MAP.get(normalized)
    if mapped:
        return mapped
    base = normalized.split("-")[0] if "-" in normalized else normalized
    return base if base in _GOOGLE_LANGS else "en"


def _split_long_text(text: str) -> list[str]:
    """Split oversized text on sentence boundaries so no chunk exceeds the cap."""
    parts: list[str] = []
    current = ""
    for piece in re.split(r"(?<=[.!?।])\s+", text):
        if len(current) + len(piece) + 1 <= _MAX_CHUNK:
            current = f"{current} {piece}".strip()
        else:
            if current:
                parts.append(current)
            # A single monster sentence still gets hard-split.
            while len(piece) > _MAX_CHUNK:
                parts.append(piece[:_MAX_CHUNK])
                piece = piece[_MAX_CHUNK:]
            current = piece
    if current:
        parts.append(current)
    return parts


def translate_to(text: str, lang_code: str) -> str:
    """Translate `text` to `lang_code`. English targets and failures return
    the original text unchanged — translation must never break an answer."""
    if not text or is_english(lang_code):
        return text
    try:
        target = _resolve_google_lang(lang_code)
        translator = GoogleTranslator(source="auto", target=target)
        chunks = _split_long_text(text) if len(text) > _MAX_CHUNK else [text]
        translated = [translator.translate(chunk) or chunk for chunk in chunks]
        return " ".join(t.strip() for t in translated if t and t.strip())
    except Exception as e:
        print(f"Translation to '{lang_code}' failed (returning English): {e}")
        return text


async def translate_to_async(text: str, lang_code: str) -> str:
    """Threadpool wrapper — deep-translator is blocking network I/O."""
    from fastapi.concurrency import run_in_threadpool

    if not text or is_english(lang_code):
        return text
    return await run_in_threadpool(translate_to, text, lang_code)
