"""Core observability: request IDs, redacted structured logs, metrics.

Stdlib only (Render free tier stays lean). Exposes Prometheus exposition text
without requiring prometheus_client; OpenTelemetry is used opportunistically
(if opentelemetry-api is installed, spans are created, else no-op).

What flows here (launch 14-15):
  - RequestIDMiddleware: every request gets X-Request-ID (or reuses the
    caller's), logged with endpoint, status, duration_ms, error type.
  - Structured JSON access log → stdout + logs/access.jsonl (Loki-ready).
  - In-memory metrics registry → GET /metrics (Prometheus text format).
  - Secret redaction: values for KEY/TOKEN/SECRET/PASSWORD/AUTHORIZATION/
    API_KEY/BEARER patterns are replaced with "[REDACTED]" everywhere —
    headers, query params, and log kwargs. NEVER log raw secrets.

Job status transitions are recorded via record_job_event() (ingest_jobs.py
calls it); model latency / token / cost traces live in
services/rag/trace_log.py and bump the llm_* metrics here.
"""
import json
import logging
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Optional

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

LOG_DIR = Path(__file__).resolve().parents[3] / "logs"
ACCESS_LOG_FILE = LOG_DIR / "access.jsonl"

logger = logging.getLogger("health_api.access")

# ---------------------------------------------------------------------------
# Secret redaction — NEVER log KEY/TOKEN/SECRET/PASSWORD material
# ---------------------------------------------------------------------------

_SECRET_KEY_RE = re.compile(
    r"(key|token|secret|password|passwd|pwd|authorization|api[_-]?key|"
    r"access[_-]?token|refresh[_-]?token|bearer|session[_-]?id|otp|pin)",
    re.IGNORECASE,
)
_BEARER_VALUE_RE = re.compile(r"\b(Bearer\s+)[\w\-.~+/=]+", re.IGNORECASE)
_SECRET_ASSIGN_RE = re.compile(
    r"(?i)((?:api[_-]?key|token|secret|password|passwd|pwd)\s*[:=]\s*['\"]?)"
    r"[^'\"\s,}]+"
)
REDACTED = "[REDACTED]"
_MAX_FIELD_CHARS = 2000


def is_secret_key(name: str) -> bool:
    return bool(_SECRET_KEY_RE.search(name or ""))


def redact_text(text: str) -> str:
    """Scrub bearer tokens and key=secret assignments from free text."""
    if not text:
        return text
    text = _BEARER_VALUE_RE.sub(r"\1" + REDACTED, text)
    text = _SECRET_ASSIGN_RE.sub(r"\1" + REDACTED, text)
    return text[:_MAX_FIELD_CHARS]


def redact_mapping(data: dict) -> dict:
    """Return a copy with secret-looking keys redacted and values truncated."""
    out = {}
    for k, v in (data or {}).items():
        if is_secret_key(str(k)):
            out[k] = REDACTED
        elif isinstance(v, str):
            out[k] = redact_text(v)
        elif isinstance(v, dict):
            out[k] = redact_mapping(v)
        else:
            out[k] = v
    return out


def redact_query_params(query_string: str) -> str:
    """Keep param KEYS (useful for debugging) but redact secret VALUES."""
    if not query_string:
        return ""
    parts = []
    for pair in query_string.split("&"):
        if "=" in pair:
            k, _, v = pair.partition("=")
            parts.append(f"{k}={REDACTED if is_secret_key(k) else v[:64]}")
        else:
            parts.append(pair[:64])
    return "&".join(parts)


# ---------------------------------------------------------------------------
# Structured event log (stdout + JSONL file; Loki/promtail-ready)
# ---------------------------------------------------------------------------

def _write_jsonl(path: Path, event: dict) -> None:
    try:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(event, ensure_ascii=False, default=str) + "\n")
    except OSError as e:
        print(f"observability log write failed: {e}")


def log_event(event_type: str, file: Optional[Path] = None, **fields: Any) -> dict:
    """Emit one redacted JSON event to stdout (+ JSONL file). Never raises."""
    event = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "type": event_type}
    for k, v in fields.items():
        if is_secret_key(k):
            event[k] = REDACTED
        elif isinstance(v, str):
            event[k] = redact_text(v)
        elif isinstance(v, dict):
            event[k] = redact_mapping(v)
        else:
            event[k] = v
    line = json.dumps(event, ensure_ascii=False, default=str)
    print(line, flush=True)
    try:
        _write_jsonl(file or ACCESS_LOG_FILE, event)
    except Exception:
        pass  # stdout already carries the event; logging must never break requests
    return event


# ---------------------------------------------------------------------------
# In-memory metrics (Prometheus exposition rendered manually, no new deps)
# ---------------------------------------------------------------------------

_lock = threading.Lock()
_counters: dict[str, dict[tuple, float]] = {}
_sums: dict[str, dict[tuple, float]] = {}  # sum + count for latency metrics


def _bump(store: dict, name: str, labels: tuple, value: float) -> None:
    with _lock:
        series = store.setdefault(name, {})
        series[labels] = series.get(labels, 0.0) + value


def inc_counter(name: str, value: float = 1.0, **labels: str) -> None:
    _bump(_counters, name, tuple(sorted(labels.items())), value)


def observe_latency(name: str, value_ms: float, **labels: str) -> None:
    key = tuple(sorted(labels.items()))
    _bump(_sums, name + "_sum_ms", key, value_ms)
    _bump(_counters, name + "_count", key, 1.0)


def reset_metrics() -> None:
    """Tests only — clears all in-memory series."""
    with _lock:
        _counters.clear()
        _sums.clear()


def _fmt_labels(labels: tuple) -> str:
    if not labels:
        return ""
    return "{" + ",".join(f'{k}="{v}"' for k, v in labels) + "}"


_METRIC_HELP = {
    "http_requests_total": "Total HTTP requests by method, endpoint and status.",
    "http_request_duration_count": "Count of HTTP requests with duration observed.",
    "http_request_duration_sum_ms": "Sum of HTTP request durations in ms.",
    "llm_requests_total": "Total LLM calls by model and status.",
    "llm_latency_count": "Count of LLM calls with latency observed.",
    "llm_latency_sum_ms": "Sum of LLM call latencies in ms.",
    "rag_cache_hits_total": "RAG query-cache hits.",
    "ingest_jobs_total": "Ingestion jobs by status.",
    "errors_total": "Errors by type and endpoint.",
}


def render_prometheus() -> str:
    """Render all series in Prometheus text exposition format."""
    lines = []
    with _lock:
        snapshot = {
            name: dict(series)
            for store in (_counters, _sums)
            for name, series in store.items()
        }
    for name in sorted(snapshot):
        base = name.replace("_sum_ms", "").replace("_count", "")
        if name in _METRIC_HELP:
            lines.append(f"# HELP {name} {_METRIC_HELP[name]}")
            lines.append(f"# TYPE {name} {'counter' if not name.endswith('_sum_ms') else 'counter'}")
        elif base in _METRIC_HELP and name.endswith(("_sum_ms", "_count")):
            pass
        for labels, value in sorted(snapshot[name].items()):
            if value == int(value):
                value = int(value)
            lines.append(f"{name}{_fmt_labels(labels)} {value}")
    return "\n".join(lines) + "\n"


def metrics_snapshot() -> dict:
    """JSON-friendly snapshot for /health details and debugging."""
    with _lock:
        return {
            name: [
                {"labels": dict(labels), "value": v}
                for labels, v in series.items()
            ]
            for store in (_counters, _sums)
            for name, series in store.items()
        }


def record_job_event(job_id: str, filename: str, status: str,
                     error: Optional[str] = None) -> None:
    """Structured log + metric for every ingest job status transition."""
    inc_counter("ingest_jobs_total", status=status)
    log_event("job_status", job_id=job_id, filename=filename,
              status=status, error=error or "")


# ---------------------------------------------------------------------------
# Request-ID middleware: request ID, endpoint, status, duration, error type
# ---------------------------------------------------------------------------

REQUEST_ID_HEADER = "X-Request-ID"


def _normalize_endpoint(request: Request) -> str:
    route = request.scope.get("route")
    path = getattr(route, "path", None)
    if path:
        return path
    # Fallback: collapse numeric/uuid segments so cardinality stays bounded.
    seg = re.sub(r"/[0-9a-fA-F-]{8,}(?=/|$)", "/:id", request.url.path)
    return re.sub(r"/\d+(?=/|$)", "/:id", seg)


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Assign/propagate X-Request-ID; emit one access event per request."""

    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = (
            request.headers.get(REQUEST_ID_HEADER)
            or request.headers.get("X-Correlation-ID")
            or uuid.uuid4().hex[:16]
        )
        request.state.request_id = request_id
        start = time.perf_counter()
        status = 500
        error_type = ""
        try:
            response = await call_next(request)
            status = response.status_code
            if status >= 400:
                error_type = f"http_{status}"
            return response
        except Exception as e:
            error_type = type(e).__name__
            raise
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            endpoint = _normalize_endpoint(request)
            if status >= 500 or error_type:
                inc_counter("errors_total", error_type=error_type or f"http_{status}",
                            endpoint=endpoint)
            inc_counter("http_requests_total", method=request.method,
                        endpoint=endpoint, status=str(status))
            observe_latency("http_request_duration", duration_ms, endpoint=endpoint)
            try:
                if "response" in dir():
                    response.headers[REQUEST_ID_HEADER] = request_id  # type: ignore[name-defined]
            except Exception:
                pass
            log_event(
                "http_access",
                request_id=request_id,
                method=request.method,
                endpoint=endpoint,
                status=status,
                duration_ms=duration_ms,
                error_type=error_type,
                query=redact_query_params(request.url.query),
            )


def get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")
