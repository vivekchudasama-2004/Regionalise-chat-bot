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
    src/shared/lib/    api/(client·auth·cache·server) · appwrite/ · chat/ · analytics/ · db/ · i18n/(+locales/) · utils
    src/features/      feature verticals (landing/…: components·model·services)
    src/screens/       route composers (thin app/**/page.tsx wrappers import these)
    src/components/    legacy shared components (migrating to shared/ + features/)
    src/app/           route folders; co-located page.css where static styles exist
    server routes:     app/api/(alerts · analyze-report · auth/session · outbreaks)
ml/
  src/training         BioMistral QLoRA fine-tune (train.py)
  src/evaluation       model evaluation
  src/inference        Gradio test UI
  notebooks/, data/, artifacts/   (data & artifacts gitignored)
knowledge-base/        curated source documents → ingested into the RAG index
render.yaml            Render.com blueprint — backend (apps/api) on Render
deploy/README.md       deploy guide: backend → Render, frontend → Vercel
infra/docker-compose.yml    local dev orchestration
docs/                  architecture, rag, setup guides, project analysis
scripts/               setup.ps1 / start-dev.ps1
```

Styling convention: Tailwind utilities in `className` (design system in
`globals.css`); any static `style={{}}` values live in co-located `.css` files.
Inline styles that remain are dynamic values (progress %, per-item delays) or
recharts component props (`contentStyle`), which only accept JS objects.

- **Auth & data:** Appwrite (email OTP signup; chats stored one-message-per-document)
- **LLM:** NVIDIA NIM `meta/llama-3.3-70b-instruct` (primary) + Lightning AI
  fallback; cheap 8b condense leg (`LLM_PROVIDER=nim` default — see
  `apps/api/.env.example`)
- **RAG:** ChromaDB + `all-MiniLM-L6-v2` locally / `nvidia/nv-embedqa-e5-v5`
  (NIM hosted) on Render free tier
- **Outbreak analytics:** Neon Postgres via Next.js server routes
- **System shape:** see [`ARCHITECTURE.md`](ARCHITECTURE.md) (source of truth;
  supersedes `docs/rag.md` / `docs/project-analysis.md` where they disagree)

## Running locally

No Docker required — plain Python + Node.

### Install dependencies

Backend (`apps/api`, Python 3.11+):

```powershell
cd apps/api
python -m venv .venv
.venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt pytest
```

Frontend (`apps/web`, Node.js 20+):

```powershell
cd apps/web
npm install
```

Optional (ML training only): `pip install -r ml/requirements.txt`.

### Quick start (both apps)

```powershell
powershell -File scripts/setup.ps1     # one-time: venvs, deps, .env files
powershell -File scripts/start-dev.ps1 # opens API :8001 + Web :3000
```

### Backend (apps/api) — http://127.0.0.1:8001/docs

```powershell
cd apps/api
.venv\Scripts\activate
Copy-Item .env.example .env      # fill in real values
$env:PYTHONPATH = "src"
uvicorn health_api.main:app --port 8001 --reload
```

System deps: [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) for image reports.

The RAG index (`apps/api/chroma_db/`) is built from documents — see
`knowledge-base/README.md`. `apps/api/data/hospital_data.csv` must exist for
the hospitals API (kept out of git).

### Frontend (apps/web) — http://localhost:3000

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
| `python reingest_documents.py --clear` (run from `apps/api/`) | Rebuild vector index |

## Environment (summary)

| File | Purpose | Secret? |
|---|---|---|
| `apps/api/.env` (← `.env.example`) | Backend: Appwrite server key, NIM/Lightning keys, SMTP, `ALLOWED_ORIGINS`, embedding provider | Yes — never commit |
| `apps/web/.env.local` (← `.env.example`) | Frontend: `NEXT_PUBLIC_*` public IDs/URLs + server-only `DATABASE_URL`, `GEMINI_API_KEY`, `SESSION_HMAC_SECRET` | Mixed — only `NEXT_PUBLIC_*` ships to the browser |

Full key-by-key contract: [`docs/ENV_REFERENCE.md`](docs/ENV_REFERENCE.md).
Parity + deploy-time checklist: [`docs/ENV_PARITY.md`](docs/ENV_PARITY.md).

## Deployment notes

- Free-tier setup: backend → **Render** Web Service (blueprint `render.yaml`;
  Python pinned to 3.11.9 via `apps/api/.python-version`, builds with
  `apps/api/build.sh`); frontend → **Vercel** (root dir `apps/web`).
  See `deploy/README.md`. (Legacy HF Space wrapper kept in
  `archive/huggingface-space/` — unused.)
- The backend is **stateful** (ChromaDB index, local uploads) — Render free-tier
  disk is ephemeral, so re-ingest after deploys or attach a paid persistent
  disk. Do *not* host the backend on Vercel serverless.
- Restrict the Google Maps key by HTTP referrer before going public.
