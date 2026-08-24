"""
Authentication / authorization dependencies.

Verifies an Appwrite JWT passed as `Authorization: Bearer <jwt>` and exposes
FastAPI dependencies used to protect routes:

    - get_current_user : any valid, authenticated Appwrite user
    - require_admin    : authenticated user whose prefs.role == "admin"

Verification is a network round-trip against Appwrite (~100-300ms), so results
are cached per token for JWT_CACHE_TTL_SECONDS (Appwrite JWTs live ~15 min,
so a short positive-only cache can never outlive a revoked token by much).
Negative results are NEVER cached — an invalid token is re-checked every time,
and an Appwrite outage fails closed instead of serving stale identities.
"""
import hashlib
import threading
import time

from fastapi import Depends, HTTPException, Header
from appwrite.client import Client
from appwrite.services.account import Account

from health_api.services.appwrite.client import APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID

JWT_CACHE_TTL_SECONDS = 300  # 5 min << 15 min Appwrite JWT lifetime
_JWT_CACHE_MAX = 2048        # bound memory; oldest entries evicted

# token_sha256 -> (expires_unix_ts, user_dict)
_jwt_cache: dict[str, tuple[float, dict]] = {}
_jwt_cache_lock = threading.Lock()


def _cache_get(token_hash: str) -> dict | None:
    with _jwt_cache_lock:
        entry = _jwt_cache.get(token_hash)
        if entry is None:
            return None
        ts, user = entry
        if time.time() - ts > JWT_CACHE_TTL_SECONDS:
            _jwt_cache.pop(token_hash, None)
            return None
        return user


def _cache_put(token_hash: str, user: dict) -> None:
    now = time.time()
    with _jwt_cache_lock:
        # Cheap opportunistic eviction keeps the dict bounded.
        if len(_jwt_cache) >= _JWT_CACHE_MAX:
            expired = [k for k, (ts, _) in _jwt_cache.items() if now - ts > JWT_CACHE_TTL_SECONDS]
            for k in expired:
                _jwt_cache.pop(k, None)
        while len(_jwt_cache) >= _JWT_CACHE_MAX:
            _jwt_cache.pop(min(_jwt_cache, key=lambda k: _jwt_cache[k][0]))
        _jwt_cache[token_hash] = (now, user)


def _token_hash(jwt_token: str) -> str:
    """Hash the token so raw credentials never sit in process memory keys."""
    return hashlib.sha256(jwt_token.encode("utf-8")).hexdigest()


def _verify_jwt(jwt_token: str, use_cache: bool = True) -> dict:
    """Validate a JWT directly against Appwrite and return the user document."""
    token_hash = _token_hash(jwt_token)

    if use_cache:
        cached_user = _cache_get(token_hash)
        if cached_user is not None:
            return cached_user

    verify_client = Client()
    verify_client.set_endpoint(APPWRITE_ENDPOINT)
    verify_client.set_project(APPWRITE_PROJECT_ID)
    verify_client.set_jwt(jwt_token)
    account = Account(verify_client)
    user = account.get()

    # Only cache well-formed successes.
    if use_cache and user and user.get("$id"):
        _cache_put(token_hash, user)
    return user


def get_current_user(authorization: str = Header(default=None)) -> dict:
    """Require a valid Appwrite JWT; returns the verified user document."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Authorization bearer token")

    jwt_token = authorization.split(" ", 1)[1].strip()
    if not jwt_token:
        raise HTTPException(status_code=401, detail="Missing bearer token")

    try:
        user = _verify_jwt(jwt_token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    if not user or not user.get("$id"):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    """Require an authenticated user with the 'admin' role in their prefs."""
    prefs = current_user.get("prefs") or {}
    if prefs.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin privileges required")
    return current_user
