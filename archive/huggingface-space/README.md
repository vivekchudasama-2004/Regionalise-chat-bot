# Deploy: HF Space (backend) + Vercel (frontend) — free tier

HF moved Gradio/Docker Spaces behind PRO (July 2026); only **Static** Spaces and
up to **2 Gradio Spaces on ZeroGPU** stay free. This project therefore deploys:

- **Backend (`apps/api`)** → Hugging Face **Gradio SDK Space** (free ZeroGPU slot)
- **Frontend (`apps/web`)** → **Vercel Hobby** (free; runs the Next.js server
  routes for outbreaks/alerts/analyze-report, which static hosting cannot)

`space.Dockerfile` is kept for a future PRO upgrade (Docker SDK) but is unused
on the free tier.

## 1. Backend — Hugging Face Space

1. Create a Space: **Gradio** SDK, blank template, public.
2. GitHub repo → Settings → Secrets → Actions, add:
   - `HF_TOKEN` — HF access token with **write** scope
   - `HF_SPACE_REPO` — e.g. `vivek-chudasama/health-api`
3. Run **Actions → Deploy → huggingface-api**. The workflow pushes
   `app.py` + `api.readme.md` (Space metadata) + `src/health_api` + `data/`
   to the Space; HF installs `requirements.txt` (+ gradio) and runs `app.py`,
   which serves FastAPI on port 7860 (`/gradio` status page, `/docs` Swagger).

Space **Settings → Variables & secrets** (not GitHub secrets):

| Key | Notes |
|---|---|
| `LIGHTNING_API_KEY` | LLM endpoint |
| `APPWRITE_*` | backend Appwrite keys |
| `SMTP_*` | email OTP |
| `ALLOWED_ORIGINS` | `https://<your-app>.vercel.app` (+ any custom domain) |

### Free-tier caveats

- **Ephemeral disk** — `chroma_db/` is not in git, so the RAG index starts
  empty on every rebuild. Re-ingest after deploys (`POST` documents to the
  ingest routes, or push a built `chroma_db/` to the Space manually), or
  upgrade to persistent storage.
- **`hospital_data.csv`** is git-ignored — the hospitals API is degraded
  unless you push the CSV to the Space repo manually.
- **No Tesseract** — Gradio Spaces can't apt-install system packages, so
  server-side image OCR (pytesseract) is unavailable. The frontend's
  tesseract.js client-side OCR still works.
- The Space sleeps when idle; first request after sleep is slow.

## 2. Frontend — Vercel

1. vercel.com → **Add New Project** → import this GitHub repo.
2. Set **Root Directory** to `apps/web` (build: `npm run build`, auto-detected).
3. Environment variables (from `apps/web/.env.example`):
   - `NEXT_PUBLIC_APPWRITE_ENDPOINT`, `NEXT_PUBLIC_APPWRITE_PROJECT_ID`
   - `NEXT_PUBLIC_API_URL` → `https://<owner>-<space-name>.hf.space/api`
   - `NEXT_PUBLIC_LIGHTNING_API_URL`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - `DATABASE_URL` (Neon), `GEMINI_API_KEY` — server-only, never expose
4. Deploy. Every push to the connected branch redeploys automatically.

Also add the Vercel domain as an allowed **platform/web origin** in the
Appwrite console, or auth redirects will fail.
