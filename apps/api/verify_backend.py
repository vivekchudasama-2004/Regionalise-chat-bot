"""Verify the shipped backend request/response shapes with real TestClient hits.

Covers the four documented UI states (happy / empty / error / degraded) at the
API boundary, so the docs describe behavior that was actually exercised.
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))
os.environ.setdefault("LLM_PROVIDER", "nim")

from fastapi.testclient import TestClient  # noqa: E402

from health_api.main import app  # noqa: E402

client = TestClient(app)
results = []


def hit(label, fn):
    try:
        r = fn()
        results.append((label, r.status_code, str(r.content)[:160]))
    except Exception as e:
        results.append((label, "EXC", f"{type(e).__name__}: {e}"))


hit("GET /", lambda: client.get("/"))
hit("GET /health", lambda: client.get("/health"))
hit("GET /metrics", lambda: client.get("/metrics"))
hit("GET /metrics.json", lambda: client.get("/metrics.json"))
hit("GET /openapi.json", lambda: client.get("/openapi.json"))

# chat: empty body -> 422 validation error
hit("POST /api/chat/query (empty)", lambda: client.post("/api/chat/query", json={}))

# chat: oversized text -> 422 (max_length=1000)
hit("POST /api/chat/query (oversize)",
    lambda: client.post("/api/chat/query", json={"text": "x" * 1001}))

# chat: control-char only -> 422
hit("POST /api/chat/query (control chars)",
    lambda: client.post("/api/chat/query", json={"text": "\x01\x02"}))

# chat: valid non-streaming request (RAG path; Chroma empty -> still answers)
hit("POST /api/chat/query (non-stream)",
    lambda: client.post("/api/chat/query", json={"text": "what is fever?", "stream": False}))

# chat: streaming request returns text/event-stream
def stream_hit():
    with client.stream("POST", "/api/chat/query", json={"text": "hello", "stream": True}) as r:
        first = next(r.iter_text())
        return type("X", (), {"status_code": r.status_code,
                              "content": first[:160]})()
hit("POST /api/chat/query (stream)", stream_hit)

# auth: send-otp validation
hit("POST /api/auth/send-otp (bad email)", lambda: client.post("/api/auth/send-otp", json={"email": "nope"}))
hit("POST /api/auth/verify-otp (bad code)", lambda: client.post("/api/auth/verify-otp", json={"email": "a@b.com", "otp": "abc"}))

# hospitals: unauthenticated, rate-limit window is per-IP so a few calls are fine
hit("GET /api/hospitals", lambda: client.get("/api/hospitals"))
hit("GET /api/hospitals/cities", lambda: client.get("/api/hospitals/cities"))

# translate
hit("POST /api/translate/ (empty list)", lambda: client.post("/api/translate/", json={"texts": [], "target_lang": "hi"}))
hit("POST /api/translate/ (happy)", lambda: client.post("/api/translate/", json={"texts": ["fever"], "target_lang": "hi"}))

# speech: empty text -> 422
hit("POST /api/speech/tts/chunks (empty)", lambda: client.post("/api/speech/tts/chunks", json={"text": "   "}))

# ingest: no auth -> 401
hit("GET /api/ingest/files (no auth)", lambda: client.get("/api/ingest/files"))
hit("POST /api/ingest/upload (no auth)", lambda: client.post("/api/ingest/upload", files=[]))

# admin: no auth -> 401
hit("GET /api/admin/stats (no auth)", lambda: client.get("/api/admin/stats"))

# reports: no LLM key path -> 503 only when LIGHTNING_API_KEY absent
hit("POST /api/reports/analyze (empty)", lambda: client.post("/api/reports/analyze", data={}))

# static audio listing: html=False -> 404 on directory
hit("GET /static/audio/ (dir listing)", lambda: client.get("/static/audio/"))

for label, code, body in results:
    print(f"{label}\t-> {code}\t{body}")
