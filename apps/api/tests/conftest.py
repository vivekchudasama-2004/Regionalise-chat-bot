"""Pytest bootstrap: make `health_api` importable without installing the package."""
import os
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

# Hermetic collection: health_api.services.appwrite.client fail-fasts at import
# when credentials are absent, which aborts the whole suite (even pure tests
# like OTP hashing that never touch the network). Seed obviously-fake values
# so imports succeed; real credentials from apps/api/.env still take precedence
# (setdefault never overrides), and any test that actually calls Appwrite with
# these dummies fails loudly at call time instead of silently passing.
os.environ.setdefault("NEXT_PUBLIC_APPWRITE_PROJECT_ID", "test-dummy-project")
os.environ.setdefault("APPWRITE_API_KEY", "test-dummy-key")
os.environ.setdefault("NEXT_PUBLIC_APPWRITE_ENDPOINT", "http://127.0.0.1:9/v1")
