"""Per-user in-memory sliding-window rate limiter (stdlib only, no new deps).

Protects the expensive endpoints:
  - /api/chat/query    → paid LLM calls
  - /api/ingest/upload → CPU-heavy embedding
  - /api/speech/*      → ffmpeg + network recognition/generation

Design: sliding window keyed by (scope, identity). Identity is the verified
Appwrite user id when the request carries a valid Bearer token; otherwise the
client IP. This means anonymous traffic (the current web client) is still
throttled per IP, and authenticated traffic gets true per-user limits.

Caveat: per-process state — with multiple uvicorn workers each worker enforces
its own window, so effective limits are N x configured. Acceptable for
bill/abuse protection; move to Redis if exact limits ever matter.

Usage:

    router.add_api_route(..., dependencies=[Depends(chat_rate_limit)])
"""
import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request

from health_api.core import security

_lock = threading.Lock()
_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

# Bound memory: keys idle for 1h can never be part of a live window again.
_MAX_TRACKED_KEYS = 10_000


def _sweep(now: float) -> None:
    """Drop long-idle windows. Callers hold the lock."""
    if len(_hits) <= _MAX_TRACKED_KEYS:
        return
    stale = [k for k, dq in _hits.items() if not dq or now - dq[-1] > 3600]
    for k in stale:
        _hits.pop(k, None)


def check_rate_limit(scope: str, identity: str, limit: int, window_seconds: float) -> None:
    """Raise HTTP 429 if this (scope, identity) already used its quota."""
    now = time.monotonic()
    cutoff = now - window_seconds
    key = (scope, identity or "unknown")

    with _lock:
        dq = _hits[key]
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= limit:
            retry_after = int(window_seconds - (now - dq[0])) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded ({limit} requests per {int(window_seconds)}s). Try again later.",
                headers={"Retry-After": str(max(retry_after, 1))},
            )
        dq.append(now)
        _sweep(now)


def reset_all() -> None:
    """Test helper — clears every recorded hit."""
    with _lock:
        _hits.clear()


async def resolve_identity(request: Request) -> str:
    """Verified Appwrite user id if a valid Bearer token is present, else client IP.

    Deliberately non-fatal: an invalid/absent token falls through to IP-based
    limiting instead of rejecting the request (chat/speech are currently called
    without auth by the web client).
    """
    authorization = request.headers.get("authorization") or ""
    if authorization.lower().startswith("bearer "):
        jwt_token = authorization.split(" ", 1)[1].strip()
        if jwt_token:
            try:
                user = security._verify_jwt(jwt_token)
                if user and user.get("$id"):
                    return f"user:{user['$id']}"
            except Exception:
                pass
    client_host = request.client.host if request.client else "unknown"
    return f"ip:{client_host}"


def _make_limiter(scope: str, limit: int, window_seconds: float):
    async def _dependency(request: Request) -> None:
        identity = await resolve_identity(request)
        check_rate_limit(scope, identity, limit, window_seconds)

    return _dependency


# Shared limiters (single source of truth for route wiring).
# chat:   20 req/min/user — paid LLM calls behind each one.
# upload: 5 req/hour/user  — CPU-heavy embedding per file batch.
# speech: 30 req/min/user  — ffmpeg + external network services.
# report: 10 req/min/user  — paid LLM analysis per call.
# translate: 60 req/min/user — free upstream but abuse-prone fan-out.
# hospitals: 120 req/min/user — cheap local CSV search, abuse cap only.
# admin: 60 req/min/user — authenticated dashboard polling, abuse cap only.
# auth: 5 req/min/ip — OTP send/verify brute-force protection (ATTACK-CLASS: credential stuffing).
# notify: 30 req/min/user — fire-and-forget login webhook, abuse cap only.
chat_rate_limit = _make_limiter("chat", limit=20, window_seconds=60)
upload_rate_limit = _make_limiter("upload", limit=5, window_seconds=3600)
speech_rate_limit = _make_limiter("speech", limit=30, window_seconds=60)
report_rate_limit = _make_limiter("report", limit=10, window_seconds=60)
translate_rate_limit = _make_limiter("translate", limit=60, window_seconds=60)
hospitals_rate_limit = _make_limiter("hospitals", limit=120, window_seconds=60)
admin_rate_limit = _make_limiter("admin", limit=60, window_seconds=60)
auth_rate_limit = _make_limiter("auth", limit=5, window_seconds=60)
notify_rate_limit = _make_limiter("notify", limit=30, window_seconds=60)
