from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI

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

install_cors(app)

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
