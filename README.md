# Health-Assistance

A medical AI assistant platform: AI health chat, RAG chat over uploaded documents,
medical report analysis (OCR + LLM), hospital finder, and an outbreak analytics
dashboard — with a full admin console.

> **Status:** personal/prototype project. It is not HIPAA certified and does not
> provide medical diagnoses.

## Architecture

```
health-chatbot-app/   Next.js 16 + React 19 frontend (App Router)
backend_fastapi/      FastAPI backend: RAG chat, hospitals, speech, translation, admin API
model/                Trained BioMistral-7B LoRA adapter artifacts (not in git)
main.py / ui.py       ML training pipeline (LoRA fine-tune) + Gradio test UI
dataset/              MedQuAD, iCliniq, HealthCareMagic training datasets (not in git)
```

- **Auth & data:** Appwrite (email OTP signup → Appwrite accounts; chats/reports in Appwrite; per-message chat storage)
- **LLM:** `lightning-ai/llama-3.3-70b` via OpenAI-compatible endpoint
- **RAG:** ChromaDB + `all-MiniLM-L6-v2` embeddings over PDFs/TXTs in `backend_fastapi/data/`
- **Outbreak analytics:** Neon Postgres via Next.js server routes

## Running locally

### Backend
```bash
cd backend_fastapi
python -m venv .venv && .venv\Scripts\activate     # Windows
pip install -r requirements.txt
copy .env.example .env                              # then fill in real values
uvicorn main:app --port 8001 --reload
```

System deps: [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) for image reports
(ffmpeg ships via `imageio-ffmpeg`).

The RAG index (`chroma_db/`) is built from PDFs you place in `data/`:
```bash
python reingest_documents.py            # add --clear to rebuild from scratch
```

`hospital_data.csv` must also exist in `data/` for the hospitals API (large file,
kept out of git).

### Frontend
```bash
cd health-chatbot-app
npm install
copy .env.example .env.local             # then fill in real values
node scripts/create-tables.js            # one-time Appwrite schema setup (needs APPWRITE_API_KEY)
npm run dev                              # http://localhost:3000
```

## ML training (optional)

`main.py` fine-tunes BioMistral-7B with QLoRA on the QA datasets.
Deps: root `requirements-ml.txt`. Artifacts land in `model/`.

## Scripts worth knowing

| Script | Purpose |
|---|---|
| `backend_fastapi/scripts/create_chat_message_collections.py` | One-time per-message chat schema |
| `backend_fastapi/scripts/migrate_chats_to_messages.py` | Migrates legacy JSON-blob chats |
| `backend_fastapi/scripts/tighten_existing_permissions.py` | Locks down legacy world-readable data |
| `health-chatbot-app/scripts/create-tables.js` | Appwrite DB/collections/bucket bootstrap |

## Deployment notes

- The backend is **stateful** (SQLite vector store, local uploads) — deploy to a
  VM/container host (Railway, Fly.io, VPS), *not* Vercel serverless.
- Restrict the Google Maps key by HTTP referrer before going public.
