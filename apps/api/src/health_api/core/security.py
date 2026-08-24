"""
Authentication / authorization dependencies.

Verifies an Appwrite JWT passed as `Authorization: Bearer <jwt>` and exposes
FastAPI dependencies used to protect routes:

    - get_current_user : any valid, authenticated Appwrite user
    - require_admin    : authenticated user whose prefs.role == "admin"

No third-party libraries are used beyond the already-installed Appwrite SDK.
"""
from fastapi import Depends, HTTPException, Header
from appwrite.client import Client
from appwrite.services.account import Account

from health_api.services.appwrite.client import APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID


def _verify_jwt(jwt_token: str) -> dict:
    """Validate a JWT directly against Appwrite and return the user document."""
    verify_client = Client()
    verify_client.set_endpoint(APPWRITE_ENDPOINT)
    verify_client.set_project(APPWRITE_PROJECT_ID)
    verify_client.set_jwt(jwt_token)
    account = Account(verify_client)
    return account.get()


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
