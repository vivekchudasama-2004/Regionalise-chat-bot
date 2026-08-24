from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import ingest, chat, speech, translate_v2 as translate, reports, admin, notifications, hospitals, auth
import os

app = FastAPI(title="Data-Aware RAG System API")

# CORS Configuration
# Explicit allow-list only. Never combine "*" with allow_credentials=True.
# Extra origins (e.g. a deployed frontend or ngrok URL) can be added via the
# ALLOWED_ORIGINS env var as a comma-separated list.
origins = [
    "http://localhost:3000",  # Next.js frontend
    "http://127.0.0.1:3000",
]
_extra = os.getenv("ALLOWED_ORIGINS", "")
origins.extend([o.strip() for o in _extra.split(",") if o.strip()])

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Include Routers
app.include_router(ingest.router, prefix="/api/ingest", tags=["Ingestion"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])
app.include_router(speech.router, prefix="/api/speech", tags=["Speech"])
app.include_router(translate_v2.router, prefix="/api/translate", tags=["Translation"])
app.include_router(reports.router, prefix="/api/reports", tags=["Reports"])
app.include_router(hospitals.router, prefix="/api/hospitals", tags=["Hospitals"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["Notifications"])
app.include_router(auth.router) # Prefix is handled in auth.py
app.include_router(admin.router) # Prefix is handled in admin.py


@app.get("/")
async def root():
    return {"message": "Data-Aware RAG System API is running"}

def get_ngrok_url():
    """
    Check local ngrok API to find public URL.
    """
    try:
        import requests
        # ngrok's local API
        response = requests.get("http://127.0.0.1:4040/api/tunnels", timeout=1)
        if response.status_code == 200:
            data = response.json()
            tunnels = data.get("tunnels", [])
            for tunnel in tunnels:
                # Find tunnel pointing to our port
                if tunnel.get("config", {}).get("addr", "").endswith("8001"):
                    return tunnel.get("public_url")
    except:
        pass
    return None

@app.on_event("startup")
async def startup_event():
    print("\n" + "="*50)
    print(f"🚀 API Running on: http://127.0.0.1:8001")

    # Warm up the embedding model in the background so the first
    # RAG query doesn't pay cold-start latency.
    import threading
    try:
        from services.rag_service import warmup_embeddings
        threading.Thread(target=warmup_embeddings, daemon=True).start()
    except Exception as e:
        print(f"Embedding warmup skipped: {e}")

    # Try to find ngrok URL
    public_url = get_ngrok_url()
    if public_url:
        print(f"🌍 Public Access:  {public_url}")
        print(f"🔗 Swagger UI:     {public_url}/docs")
    else:
        print("🌍 Public Access:  Not detected (Ngrok not running?)")
    
    print("="*50 + "\n")
