"""Confirm POST /api/translate/ works after the NameError fix."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))
os.environ.setdefault("LLM_PROVIDER", "nim")

from fastapi.testclient import TestClient  # noqa: E402

from health_api.main import app  # noqa: E402

client = TestClient(app)
r = client.post("/api/translate/", json={"texts": ["fever"], "target_lang": "hi"})
print("HAPPY", r.status_code, r.content[:200])
r = client.post("/api/translate/", json={"texts": [], "target_lang": "hi"})
print("EMPTY", r.status_code, r.content[:200])
r = client.post("/api/translate/", json={"texts": ["fever"], "target_lang": "EN-IN"})
print("NORMALIZED LANG", r.status_code, r.content[:200])
r = client.post("/api/translate/", json={"texts": ["x" * 2001], "target_lang": "hi"})
print("OVERSIZE", r.status_code, r.content[:150])
r = client.post("/api/translate/", json={"texts": ["a"] * 21, "target_lang": "hi"})
print("TOO MANY", r.status_code, r.content[:150])
