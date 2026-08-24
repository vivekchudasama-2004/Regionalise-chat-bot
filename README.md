# Health-Assistance

A medical AI assistant platform: AI health chat, RAG chat over uploaded documents,
medical report analysis (OCR + LLM), hospital finder, and an outbreak analytics
dashboard — with a full admin console.

> **Status:** personal/prototype project. It is not HIPAA certified and does not
> provide medical diagnoses.

## Monorepo layout

```
apps/
  api/                 FastAPI backend (src/health_api package)
    src/health_api/    routes/ · controllers/ · repositories/ · entities/ · schemas/
                       core/ · services(rag/llm/appwrite/speech/report_analysis) · db/ · middleware/
    scripts/           schema setup, migrations, permission tightening, seed/test utilities
    tests/             unit (+ future integration)
  web/                 Next.js 16 frontend (App Router)
    src/lib/           api/(client·auth·cache·server) · appwrite/ · chat/ · analytics/ · db/ · i18n/(+locales/) · utils
    src/components/    layout/ · chat/ · outbreaks/ · admin/ · auth/ · alerts/ · onboarding/ · errors/ · ui/ · fx/
    src/app/           route folders; co-located page.css where static styles exist
ml/
  src/training         BioMistral QLoRA fine-tune (train.py)
  src/evaluation       model evaluation
  src/inference        Gradio test UI
  notebooks/, data/, artifacts/   (data & artifacts gitignored)
knowledge-base/        curated source documents → ingested into the RAG index
deploy/huggingface-space/   deploy TARGET wrapper (space.Dockerfile), not a second app
infra/docker-compose.yml    local dev orchestration
docs/                  architecture, rag, setup guides, project analysis
scripts/               setup.ps1 / start-dev.ps1
```

Styling convention: Tailwind utilities in `className` (design system in
`globals.css`); any static `style={{}}` values live in co-located `.css` files.
Inline styles that remain are dynamic values (progress %, per-item delays) or
recharts component props (`contentStyle`), which only accept JS objects.

- **Auth & data:** Appwrite (email OTP signup; chats stored one-message-per-document)
- **LLM:** `lightning-ai/llama-3.3-70b` via OpenAI-compatible endpoint
- **RAG:** ChromaDB + `all-MiniLM-L6-v2` embeddings
- **Outbreak analytics:** Neon Postgres via Next.js server routes

## Running locally

### Backend (apps/api)

```powershell
cd apps/api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt pytest
Copy-Item .env.example .env      # fill in real values
$env:PYTHONPATH = "src"
uvicorn health_api.main:app --port 8001 --reload
```

Or everything at once: `powershell -File scripts/setup.ps1` then `scripts/start-dev.ps1`.
Docker alternative: `docker compose -f infra/docker-compose.yml up --build`.

System deps: [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) for image reports.

The RAG index (`apps/api/chroma_db/`) is built from documents — see
`knowledge-base/README.md`. `apps/api/data/hospital_data.csv` must exist for
the hospitals API (kept out of git).

### Frontend (apps/web)

```powershell
cd apps/web
npm install
Copy-Item .env.example .env.local   # fill in real values
node scripts/create-tables.js       # one-time Appwrite schema setup (needs APPWRITE_API_KEY)
npm run dev                         # http://localhost:3000
```

## ML training (optional)

See `ml/src/training/train.py`; deps in `ml/requirements.txt`. Artifacts land in
`ml/artifacts/` (gitignored).

## Useful commands

| Command | Purpose |
|---|---|
| `pytest tests/unit -q` (in apps/api) | Backend unit tests |
| `npm run typecheck` / `lint` (in apps/web) | Frontend gates |
| `python scripts/create_chat_message_collections.py` | Per-message chat schema |
| `python scripts/migrate_chats_to_messages.py` | Migrate legacy chat blobs |
| `python scripts/tighten_existing_permissions.py` | Lock down legacy Appwrite permissions |
| `python reingest_documents.py --clear` | Rebuild vector index |

## Deployment notes

- The backend is **stateful** (SQLite vector store, local uploads) — deploy to a
  VM/container host (Railway, Fly.io, VPS) or the HF Space under `deploy/`;
  *not* Vercel serverless.
- Restrict the Google Maps key by HTTP referrer before going public.
