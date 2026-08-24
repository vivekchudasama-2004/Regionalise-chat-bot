"""One structured JSON log line per RAG request → stdout + logs/rag.jsonl.

{"q", "standalone_q", "chunks": [{"file","page","score"}], timings per stage}

This is what turns tuning (FETCH_K, COSINE_CUTOFF, rerank weights) into an
evidence-driven loop instead of vibes. Logging must never break a request:
every failure degrades to stdout-only.
"""
import json
import time
from pathlib import Path

LOG_DIR = Path(__file__).resolve().parents[4] / "logs"
LOG_FILE = LOG_DIR / "rag.jsonl"


def log_rag_event(
    q: str,
    standalone_q: str,
    chunks: list,
    t_condense_ms: float,
    t_retrieve_ms: float,
    t_answer_ms: float,
    cached: bool = False,
) -> None:
    event = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "q": q,
        "standalone_q": standalone_q,
        "cached": cached,
        "chunks": chunks,
        "t_condense_ms": round(t_condense_ms),
        "t_retrieve_ms": round(t_retrieve_ms),
        "t_answer_ms": round(t_answer_ms),
    }
    line = json.dumps(event, ensure_ascii=False)
    print(line)
    try:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError as e:
        print(f"rag.jsonl write failed: {e}")
