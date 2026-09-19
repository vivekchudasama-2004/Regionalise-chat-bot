"""Per-request LLM cost trace (tokens + latency + model + purpose).

One JSONL line per LLM call → stdout + logs/llm_traces.jsonl, and bumps the
llm_* counters in core.observability (imported lazily to avoid cycles).

WHY: token/cost/latency evidence for EVAL-02 and COST-01 — every prompt or
model change replays the same traces and compares cost, not just quality.
Redaction: prompts/answers are NEVER stored here (PII/health text); only
lengths, token counts, model id, purpose, latency, and outcome.

Usage:
    from health_api.services.rag.trace_log import log_llm_trace
    log_llm_trace(model="...", purpose="answer", prompt_chars=...,
                  tokens_in=..., tokens_out=..., latency_ms=..., status="ok")
"""
import json
import time
from pathlib import Path

LOG_DIR = Path(__file__).resolve().parents[4] / "logs"
TRACE_FILE = LOG_DIR / "llm_traces.jsonl"


def log_llm_trace(
    *,
    model: str,
    purpose: str,
    prompt_chars: int,
    tokens_in: int | None = None,
    tokens_out: int | None = None,
    latency_ms: float = 0.0,
    status: str = "ok",
) -> None:
    """Record one LLM call. Never raises; never stores prompt/answer text."""
    event = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "model": model,
        "purpose": purpose,
        "prompt_chars": prompt_chars,
        "tokens_in": tokens_in,
        "tokens_out": tokens_out,
        "latency_ms": round(latency_ms, 2),
        "status": status,
    }
    line = json.dumps(event)
    print(line)
    try:
        from health_api.core import observability as obs

        obs.inc_counter("llm_requests_total", model=model, status=status)
        obs.observe_latency("llm_latency", float(latency_ms), model=model)
    except Exception as e:
        print(f"llm metrics bump failed (non-fatal): {e}")
    try:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        with open(TRACE_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError as e:
        print(f"llm_traces.jsonl write failed: {e}")
