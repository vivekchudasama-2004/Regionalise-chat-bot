"""User entity — Appwrite Auth users (not a collection; managed via Users API)."""
from typing import TypedDict

UserEntity = TypedDict(
    "UserEntity",
    {
        "$id": str,
        "name": str,
        "email": str,
        "emailVerification": bool,
        "registration": str,
        "status": bool,
        "prefs": dict,
    },
    total=False,
)


def to_public_user(raw: dict) -> dict:
    """Shape an Appwrite user document for API responses."""
    prefs = raw.get("prefs") or {}
    return {
        "uid": raw["$id"],
        "displayName": raw.get("name", ""),
        "email": raw.get("email", ""),
        "status": "active" if raw.get("status", True) else "blocked",
        "role": prefs.get("role", "user"),
        "createdAt": raw.get("registration", ""),
        "lastActive": raw.get("registration", ""),  # list() doesn't expose lastActive
    }
