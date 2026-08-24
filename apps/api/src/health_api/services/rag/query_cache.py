"""Hand-rolled in-memory RAG answer cache — stdlib only, no new deps.

Key:   sha256(normalized question + "|" + language)
Value: (answer text, structured sources list)
TTL:   10 minutes. Cap: 100 entries, oldest-evicted.

A hit skips embedding + retrieval + generation entirely (~3-5s of LLM work);
the controller replays cached answers through the normal SSE path so the UX
is indistinguishable.
"""
import hashlib
import time

_TTL_SECONDS = 600
_MAX_ENTRIES = 100

# key -> (unix_ts, answer, sources)
_CACHE: dict[str, tuple[float, str, list]] = {}


def _make_key(question: str, language: str) -> str:
    normalized = " ".join((question or "").lower().split())
    return hashlib.sha256(f"{normalized}|{language}".encode("utf-8")).hexdigest()


def get(question: str, language: str):
    """Returns (answer, sources) on a fresh hit, else None."""
    key = _make_key(question, language)
    entry = _CACHE.get(key)
    if entry is None:
        return None
    ts, answer, sources = entry
    if time.time() - ts > _TTL_SECONDS:
        _CACHE.pop(key, None)
        return None
    return answer, sources


def put(question: str, language: str, answer: str, sources: list) -> None:
    if not answer or not answer.strip():
        return
    now = time.time()

    expired = [k for k, (ts, _, _) in _CACHE.items() if now - ts > _TTL_SECONDS]
    for k in expired:
        _CACHE.pop(k, None)
    while len(_CACHE) >= _MAX_ENTRIES:
        _CACHE.pop(min(_CACHE, key=lambda k: _CACHE[k][0]))

    _CACHE[_make_key(question, language)] = (now, answer, sources)


def clear() -> None:
    _CACHE.clear()


def size() -> int:
    return len(_CACHE)
