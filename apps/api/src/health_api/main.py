import time

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
import os

from health_api.core.config import API_TITLE
from health_api.middleware.cors import install_cors
from health_api.routes import (
    admin_routes,
    auth_routes,
    chat_routes,
    hospital_routes,
    ingest_routes,
    notification_routes,
    report_routes,
    speech_routes,
    translate_routes,
)

app = FastAPI(title=API_TITLE)

# Pipeline order (project-standards §8): CORS -> request-id/log -> compress.
# NOTE: Starlette runs later-added middleware FIRST, so RequestIDMiddleware is
# added last to execute first on the way in.
install_cors(app)

# Compress JSON responses (hospital list / analytics payloads shrink ~5-10x).
# SSE streams are excluded by minimum_size + streaming semantics.
app.add_middleware(GZipMiddleware, minimum_size=1000)

from health_api.core.observability import RequestIDMiddleware, metrics_snapshot, render_prometheus

app.add_middleware(RequestIDMiddleware)

# TTS chunk files are served by URL so clients can start playback of sentence 1
# while the rest are still generating (see /api/speech/tts/chunks).
_STATIC_AUDIO_DIR = os.path.join(os.getcwd(), "static", "audio")
if not os.path.exists(_STATIC_AUDIO_DIR):
    os.makedirs(_STATIC_AUDIO_DIR, exist_ok=True)
# html=False: never serve directory indexes or auto index.html from the
# TTS output dir — only exact file URLs created by generate_speech_async.
# (Default html=True would render an attacker-uploadable listing surface.)
app.mount("/static/audio", StaticFiles(directory=_STATIC_AUDIO_DIR, html=False), name="static_audio")

# Include route routers (prefixes/dependencies are defined in routes/)
app.include_router(ingest_routes.router)
app.include_router(chat_routes.router)
app.include_router(speech_routes.router)
app.include_router(translate_routes.router)
app.include_router(report_routes.router)
app.include_router(hospital_routes.router)
app.include_router(notification_routes.router)
app.include_router(auth_routes.router)
app.include_router(admin_routes.router)


@app.get("/")
async def root():
    return {"message": "Data-Aware RAG System API is running"}


@app.get("/metrics")
async def metrics():
    """Prometheus exposition (no auth: non-secret counters only) + JSON fallback."""
    from fastapi.responses import PlainTextResponse

    return PlainTextResponse(render_prometheus(), media_type="text/plain; version=0.0.4")


@app.get("/metrics.json")
async def metrics_json():
    return {"metrics": metrics_snapshot()}


@app.get("/health")
async def health():
    """Deploy-dashboard health check: vector store opens, embeddings warm,
    LLM reachable. LLM probe result is cached (60s) so monitoring polls are cheap.
    Returns 200 while at least the core RAG stack is up; 503 if it isn't.
    """
    from fastapi.concurrency import run_in_threadpool
    from health_api.db.chroma import get_vectorstore
    from health_api.services.rag.embeddings import warm as embeddings_warm

    checks: dict[str, str] = {}

    # 1. Vector store — open + count (sync sqlite/hnsw → threadpool)
    try:
        count = await run_in_threadpool(lambda: get_vectorstore()._collection.count())
        checks["vectorstore"] = f"ok ({count} chunks)"
    except Exception as e:
        checks["vectorstore"] = f"error: {type(e).__name__}"

    # 2. Embeddings — warmed flag set by startup warmup thread
    checks["embeddings"] = "ok" if embeddings_warm else "warming"

    # 3. LLM — cached probe, never blocks /health for more than the probe itself
    checks["llm"] = await _probe_llm_cached()

    core_ok = checks["vectorstore"].startswith("ok") and checks["embeddings"] == "ok"
    from fastapi.responses import JSONResponse

    body = {"status": "ok" if core_ok else "degraded", "checks": checks}
    return JSONResponse(body, status_code=200 if core_ok else 503)


_llm_probe_cache: dict = {"ts": 0.0, "result": "unknown"}
_LLM_PROBE_TTL_SECONDS = 60


async def _probe_llm_cached() -> str:
    now = time.time()
    if now - _llm_probe_cache["ts"] < _LLM_PROBE_TTL_SECONDS:
        return _llm_probe_cache["result"]
    try:
        from health_api.services.llm.client import get_chat_llm

        llm = get_chat_llm(temperature=0, purpose="condense", max_tokens=8)
        await llm.ainvoke("ping")
        result = "ok"
    except Exception as e:
        result = f"error: {type(e).__name__}"
    _llm_probe_cache["ts"] = now
    _llm_probe_cache["result"] = result
    return result


def get_ngrok_url():
    """Check local ngrok API to find a public URL (dev convenience only)."""
    try:
        import requests

        response = requests.get("http://127.0.0.1:4040/api/tunnels", timeout=1)
        if response.status_code == 200:
            data = response.json()
            for tunnel in data.get("tunnels", []):
                if tunnel.get("config", {}).get("addr", "").endswith("8001"):
                    return tunnel.get("public_url")
    except Exception:
        pass
    return None


@app.on_event("startup")
async def startup_event():
    print("\n" + "=" * 50)
    print(f"🚀 API Running on: http://127.0.0.1:8001")

    # Warm up the embedding model in the background so the first
    # RAG query doesn't pay cold-start latency.
    import threading

    try:
        from health_api.services.rag.embeddings import warmup_embeddings

        threading.Thread(target=warmup_embeddings, daemon=True).start()
    except Exception as e:
        print(f"Embedding warmup skipped: {e}")

    public_url = get_ngrok_url()
    if public_url:
        print(f"🌍 Public Access:  {public_url}")
        print(f"🔗 Swagger UI:     {public_url}/docs")
    else:
        print("🌍 Public Access:  Not detected (Ngrok not running?)")

    print("=" * 50 + "\n")
