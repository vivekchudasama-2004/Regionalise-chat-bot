# Deploy: Render (backend) + Vercel (frontend)

- **Backend (`apps/api`)** → [Render](https://render.com/) **Web Service**
  (Python runtime, pinned to **3.11.9** via `apps/api/.python-version`)
- **Frontend (`apps/web`)** → [Vercel](https://vercel.com/) Hobby
  (runs the Next.js server routes for outbreaks/alerts/analyze-report,
  which static hosting cannot)

The Hugging Face Space path was retired (moved to `archive/huggingface-space/`);
Render deploys straight from GitHub — no CI workflow needed.

## 1. Backend — Render

### Option A: Blueprint (one click)

Render Dashboard → **New → Blueprint** → connect this GitHub repo.
`render.yaml` at the repo root pre-configures everything:

| Setting | Value |
|---|---|
| Root Directory | `apps/api` |
| Runtime | Python |
| Build Command | `bash build.sh` |
| Start Command | `uvicorn health_api.main:app --host 0.0.0.0 --port $PORT --workers 1` |
| Health Check Path | `/health` |

### Option B: Manual Web Service

Render Dashboard → **New → Web Service** → connect the repo, then set the
same values as the table above. Render picks up `apps/api/.python-version`
(3.11.9) automatically; `PYTHON_VERSION=3.11.9` is also set in the blueprint
as a fallback.

### Environment variables (Service → Environment)

From `apps/api/.env.example`:

- `LLM_PROVIDER`, `NIM_API_KEY`, `NIM_BASE_URL`, `NIM_MODEL`, `NIM_CONDENSE_MODEL`
- `LIGHTNING_API_KEY`
- `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`,
  `NEXT_PUBLIC_APPWRITE_DATABASE_ID`, `APPWRITE_OTP_COLLECTION_ID`
- `SMTP_USER`, `SMTP_PASSWORD`
- `EMBEDDING_MODEL` (default `all-MiniLM-L6-v2`)
- `ALLOWED_ORIGINS` → `https://<your-app>.vercel.app` (+ any custom domain;
  `http://localhost:3000` is always allowed)

Every push to the connected branch redeploys automatically.

### Free-tier caveats

- **512 MB RAM** — runs 1 worker (blueprint start command) with
  `EMBEDDING_PROVIDER=nim` + `EMBEDDING_MODEL=nvidia/nv-embedqa-e5-v5`
  (hosted NIM embeddings). torch/sentence-transformers are not installed on
  Render at all (trimmed from requirements.txt); local dev installs them via
  `scripts/setup.ps1`.
- **Ephemeral disk** — `chroma_db/` is not in git, so the RAG index starts
  empty on every deploy. Re-ingest after deploys (`POST` documents to the
  ingest routes, or run `python reingest_documents.py --clear` locally and
  ship the built index), or attach a paid persistent disk mounted at
  `/opt/render/project/src/apps/api/chroma_db`.
- **`hospital_data.csv`** is git-ignored — the hospitals API is degraded
  unless you add it to the repo or upload via a persistent disk.
- Free services sleep after ~15 min idle; first request after sleep is slow.

## 2. Frontend — Vercel

1. vercel.com → **Add New Project** → import this GitHub repo.
2. Set **Root Directory** to `apps/web` (build: `npm run build`, auto-detected).
3. Environment variables (from `apps/web/.env.example`):
   - `NEXT_PUBLIC_APPWRITE_ENDPOINT`, `NEXT_PUBLIC_APPWRITE_PROJECT_ID`
   - `NEXT_PUBLIC_API_URL` → `https://<your-service>.onrender.com/api`
   - `NEXT_PUBLIC_LIGHTNING_API_URL`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - `DATABASE_URL` (Neon), `GEMINI_API_KEY` — server-only, never expose
4. Deploy. Every push to the connected branch redeploys automatically.

Also add the Vercel domain as an allowed **platform/web origin** in the
Appwrite console, or auth redirects will fail.
