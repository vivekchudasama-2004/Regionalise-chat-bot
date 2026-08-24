"""Answer feedback capture (thumbs up/down per answer).

Every record stores the question, the full answer, the retrieved sources and
the rating — the fuel for prompt regression tests, rerank tuning and Langfuse
eval datasets.

Storage: append-only JSONL next to the vector store (one line per event).
Append + fsync-free is fast; reads scan the file, which is fine at feedback
volumes. Swap for a DB table later without touching callers.
"""
import json
import threading
import time
from pathlib import Path

from health_api.db.chroma import VECTOR_DB_DIR

FEEDBACK_PATH = Path(VECTOR_DB_DIR) / "feedback.jsonl"

_lock = threading.Lock()


def record_feedback(
    user_id: str,
    question: str,
    answer: str,
    rating: int,
    sources: list | None = None,
    language: str = "en-in",
) -> dict:
    """Persist one feedback event. Returns the stored record."""
    record = {
        "ts": time.time(),
        "user_id": user_id or "anonymous",
        "question": (question or "")[:2000],
        "answer": (answer or "")[:8000],
        "rating": 1 if rating >= 0 else -1,
        "sources": [
            {"label": s.get("label"), "file": s.get("file"), "page": s.get("page")}
            for s in (sources or [])
            if isinstance(s, dict)
        ],
        "language": language,
    }

    FEEDBACK_PATH.parent.mkdir(parents=True, exist_ok=True)
    with _lock:
        with open(FEEDBACK_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record


def load_feedback(limit: int | None = None) -> list[dict]:
    """Read feedback events, oldest first. `limit` keeps the most recent N."""
    try:
        lines = FEEDBACK_PATH.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    records = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            records.append(json.loads(line))
        except ValueError:
            continue
    return records[-limit:] if limit else records


def summary() -> dict:
    """Quick counts for admin dashboards."""
    records = load_feedback()
    up = sum(1 for r in records if r.get("rating", 0) > 0)
    down = len(records) - up
    return {"total": len(records), "up": up, "down": down}
