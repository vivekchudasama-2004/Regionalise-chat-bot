"""Application configuration (env-driven)."""
import os

from dotenv import load_dotenv

# Load backend/.env once at import; every module reads via helpers here.
load_dotenv()

API_TITLE = "Data-Aware RAG System API"

# CORS: explicit allow-list only — never combine "*" with allow_credentials.
_DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


def allowed_origins() -> list[str]:
    extra = os.getenv("ALLOWED_ORIGINS", "")
    origins = list(_DEFAULT_ORIGINS)
    origins.extend([o.strip() for o in extra.split(",") if o.strip()])
    return origins


def appwrite_api_key_present() -> bool:
    return bool(os.getenv("APPWRITE_API_KEY"))
