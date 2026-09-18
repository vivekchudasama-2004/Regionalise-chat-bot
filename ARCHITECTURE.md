<!-- artifact_id: ARCH-01 | version: 1.0.0 | created_by: architecturereviewer | created_at: 2026-09-16 | status: final | parent_artifacts: README.md, deploy/README.md, render.yaml | related_requirements: e2e-Step2, project-standards | approval_status: pending-CTO-signoff -->

# ARCHITECTURE.md — Health-Assistance

Source of truth for system shape as of 2026-09-16 (verified against code, not summaries).
Supersedes `docs/backend-architecture.md`, which describes a retired Flask + Firebase + BioMistral design and is **stale** (see §9 drift).

## 1. Components

```
Browser (Next.js 16, App Router, React 19)
  │  NEXT_PUBLIC_API_URL=http(s)://<fastapi>/api
  ▼
FastAPI backend (apps/api, Python 3.11.9, 1 uvicorn worker on Render free tier)
  ├── routes/ (wiring only: prefix, method, Depends) → controllers/ → services/ → repositories/ → entities/
  ├── services/rag  (pipeline, query_flow, ingest_jobs/ingest_state, embeddings, query_cache, feedback_store, followups, observability)
  ├── services/llm  (NIM primary, Lightning fallback, sticky failover chain)
  ├── services/appwrite, services/email (SMTP OTP), services/speech, services/report_analysis, services/data_service (pandas agent)
  ├── db/chroma.py  (persistent Chroma singleton, cosine/HNSW, double-checked locking)
  ├── core/ (config, security, rate_limit) + middleware/cors.py
  └── static/audio (TTS chunk files, html=False, no index)
  │
  ├──► ChromaDB (apps/api/chroma_db/, 49M on disk, SQLite+HNSW, gitignored, ephemeral on Render)
  ├──► Appwrite Cloud nyc (auth email-OTP, chats one-message-per-doc, reports, OTP collection; backend uses server API key)
  ├──► Neon Postgres via @neondatabase/serverless (outbreak analytics + alert subscriptions; TOUCHED ONLY FROM Next.js server routes, never the browser)
  ├──► NVIDIA NIM (integrate.api.nvidia.com/v1, meta/llama-3.3-70b-instruct + 8b condense) / Lightning AI fallback (lightning-ai/llama-3.3-70b)
  ├──► NIM hosted embeddings (nvidia/nv-embedqa-e5-v5) on Render | sentence-transformers all-MiniLM-L6-v2 locally
  ├──► Gemini 1.5-flash via Next.js server route /api/analyze-report (server-only GEMINI_API_KEY)
  └──► Google Maps JS API (hospital finder, referrer-restricted key) + Leaflet/react-leaflet for admin/outbreak maps
```

Frontend (`apps/web`, Node 20+): `src/app/` routes (dashboard, chat, data-chat, regional-chat, reports, hospitals, activity, admin, login/signup/reset-password) + 4 server routes (`api/alerts`, `api/analyze-report`, `api/auth/session`, `api/outbreaks`) + `src/lib/` (api/client·auth·cache·server, appwrite/, chat/, db/neon.ts, auth/session, security/ssrf, i18n, analytics) + middleware.ts (HMAC session gate). Build: `npm run build`, Vercel root dir `apps/web`.

Monorepo extras: `ml/` (BioMistral QLoRA train/eval/Gradio, optional, own requirements), `knowledge-base/raw` (117M: government/ + medical/) → ingest → Chroma, `infra/docker-compose.yml` (local orchestration), `scripts/setup.ps1 + start-dev.ps1`.

## 2. Data flow (request paths)

| Path | Flow |
|---|---|
| Health chat (RAG) | Browser → `POST {API}/api/chat/query` (per-IP/per-user sliding-window limit, paid-LLM guard) → condense (cheap 8b) → Chroma cosine retrieval → grounded prompt → FallbackChatLLM streams SSE → Appwrite chat message docs (one doc per message) |
| Doc ingest | Authenticated `POST /api/ingest/upload` → chunk → embed (local 400MB torch worker **or** NIM hosted) → Chroma persist; jobs/state tracked in `services/rag/ingest_*`; `reingest_documents.py --clear` rebuilds after model switch |
| Outbreak analytics | Browser → Next.js `GET /api/outbreaks?type=states…` → `lib/db/neon.ts` (`neon(DATABASE_URL)`, process-local LRU ≤200 entries, `ensureTableOnce` idempotent DDL) → Neon Postgres (unique_id `STATE/DISTRICT/YEAR/WEEK/SERIAL` carries the date filter; ISO-week math in route) → recharts maps/tables |
| Alerts | Browser → `/api/alerts` → Neon subscriptions; writes call `invalidateQueryCache(prefix)` |
| Report analysis | Browser (Tesseract.js OCR client-side optional) → `POST /api/analyze-report` (requireUserId, 20k-char cap, SSRF-gated fileUrl fetch) → Gemini 1.5-flash JSON extraction (patientName/Id, date, type, summary, biomarkers, recommendations) |
| Hospitals | `GET /api/hospitals` ← CSV (`apps/api/data/hospital_data.csv`, gitignored) via repository; frontend renders Google Maps / Leaflet |
| Speech | `/api/speech/*` (rate-limited) → SpeechRecognition/gTTS + ffmpeg → `/static/audio/<chunk>` URL for progressive playback |
| Translate | `/api/translate/*` → deep-translator |
| Auth/session | Appwrite email-OTP signup → `/api/auth/session` mints HMAC cookie (SESSION_HMAC_SECRET ≥32ch, `openssl rand -hex 32`) → middleware.ts verifies signature on `/dashboard /chat /reports /hospitals /admin`, redirects anon→/login, authed /login→/dashboard |

Backend layering rule (enforced): `routes/` = paths+methods+prefixes+tags+Depends only. Business logic lives in controllers/services, persistence in repositories, collection/table IDs in entities (`services/appwrite/client.py` re-exports them for scripts).

## 3. Persistence

| Store | What | Where / size | Durability |
|---|---|---|---|
| ChromaDB | RAG vectors, cosine/HNSW, process-wide singleton | `apps/api/chroma_db/` — **49M**, `chroma.sqlite3` + 2 collection dirs | Gitignored; docker volume-mounted locally; **ephemeral on Render free tier — starts empty every deploy**, re-ingest (`POST` ingest routes or `reingest_documents.py --clear`) or attach paid disk at `/opt/render/project/src/apps/api/chroma_db` |
| Neon Postgres | Outbreak facts + alert subscriptions; `CREATE TABLE IF NOT EXISTS` once per server instance | `DATABASE_URL`, server-routes only | Managed/durable; short-TTL LRU in `neon.ts` (writes invalidate) |
| Appwrite Cloud | Users, OTP docs (`otp_verifications`), chat sessions + per-message docs (`AI_CHAT_SESSIONS`, `REGIONAL_CHAT_SESSIONS`, `CHAT_MESSAGES`, `REGIONAL_CHAT_MESSAGES`), reports | `*.appwrite.global / *.cloud.appwrite.io`, nyc region | Managed; perms tightened via `tighten_existing_permissions.py`; legacy blobs migrated via `migrate_chats_to_messages.py` |
| Local files | `data/hospital_data.csv` (hospitals API degrades without it), `static/audio` TTS chunks, `knowledge-base/raw` 117M source docs | Gitignored / volumes | Ephemeral on Render |
| ML artifacts | `ml/artifacts/`, notebooks data | Gitignored | Local only |

Embedding-model switch (local MiniLM ↔ NIM e5-v5) changes vector space → **full `--clear` reingest mandatory**.

## 4. Deploy topology — local == prod

| | Local | Prod |
|---|---|---|
| API | `PYTHONPATH=src uvicorn health_api.main:app --port 8001 --reload` (or compose `health-api:8001`) | Render Web Service, root `apps/api`, `bash build.sh`, `uvicorn health_api.main:app --host 0.0.0.0 --port $PORT --workers 1`, health check `/health` (vectorstore count + embeddings-warm flag + cached 60s LLM probe; 200 ok / 503 degraded) |
| Web | `npm run dev` :3000, `NEXT_PUBLIC_API_URL=http://127.0.0.1:8001/api` | Vercel, root `apps/web`, `NEXT_PUBLIC_API_URL=https://<service>.onrender.com/api`; server routes (outbreaks/alerts/analyze-report) require Vercel, not static hosting |
| Contract deltas only | torch + sentence-transformers installed locally (`scripts/setup.ps1`); `EMBEDDING_PROVIDER=local` | No torch (trimmed from requirements); `EMBEDDING_PROVIDER=nim` + `EMBEDDING_MODEL=nvidia/nv-embedqa-e5-v5`; 512MB/1 worker; ephemeral disk; free sleep ~15min idle; Python 3.11.9 (`.python-version` + blueprint fallback) |

`render.yaml` is the one-click blueprint. Retired: `archive/huggingface-space/` (never use; backend must not run on Vercel serverless — stateful Chroma + long streams).

## 5. Env contract

Backend (`apps/api/.env` ← `.env.example`): `LLM_PROVIDER=nim`, `NIM_API_KEY/BASE_URL/MODEL/CONDENSE_MODEL`, `LIGHTNING_API_KEY`, `APPWRITE_ENDPOINT/PROJECT_ID/API_KEY`, `NEXT_PUBLIC_APPWRITE_DATABASE_ID`, `APPWRITE_OTP_COLLECTION_ID=otp_verifications`, `SMTP_USER/PASSWORD`, `EMBEDDING_MODEL` (+`EMBEDDING_PROVIDER`), `ALLOWED_ORIGINS` (localhost:3000 baked in).
Frontend (`apps/web/.env.local`): `NEXT_PUBLIC_APPWRITE_ENDPOINT/PROJECT_ID`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_LIGHTNING_API_URL`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, server-only `DATABASE_URL`, server-only `GEMINI_API_KEY` (**never** `NEXT_PUBLIC_GEMINI_*`), `SESSION_HMAC_SECRET` (≥32ch, fail-closed in prod), optional `SSRF_ALLOWED_HOSTS` (Appwrite storage suffixes built in).

## 6. Failure modes

Render cold start/sleep → slow first hit (`/health` 503 while embeddings warming; LLM probe cached 60s). Chroma empty after deploy → RAG degraded until re-ingest. Missing `hospital_data.csv` → hospitals degraded. LLM candidate down → sticky failover walks NIM_MODEL→nemotron-70b→llama-3.1-8b→Lightning (pre-output failures skip; mid-stream failures raise, tokens already yielded). Missing `GEMINI_API_KEY` → analyze-report 503; unauthenticated → 401. Rate-limit breach → 429 + `Retry-After` (per-process windows: N workers ⇒ N× quota; Redis if exactness ever matters). Neon transient → DDL promise dropped, never cached-poisoned; query failures never cached. Oversize report text → 413.

## 7. Security surface

CORS explicit allow-list only (`localhost:3000` + `ALLOWED_ORIGINS`; never `*` + credentials); methods GET/POST/PUT/DELETE/OPTIONS; headers Authorization/Content-Type. GZip ≥1000B (SSE excluded). Next CSP (unsafe-inline/eval required by Next/Tailwind; lockdown via frame-ancestors/object/connect allowlists) + DENY framing, nosniff, strict-origin referrer, HSTS preload, mic/geo Permissions-Policy, COOP same-origin. Session = HMAC-verified cookie, existence never trusted. Paid/authenticated paths gated (`requireUserId`, `get_current_user`, `require_admin`, per-scope rate limits keyed on verified Appwrite user id else IP, 10k-key sweep). SSRF allowlist on fileUrl fetch. TTS static dir `html=False` (no listings). Secrets server-side only (Appwrite API key, Gemini, DATABASE_URL, SMTP, HMAC). Maps key must be HTTP-referrer restricted; Vercel domain must be added as Appwrite platform origin. Prototype: not HIPAA-certified, no medical diagnoses.

## 8. Compliance verdict (Gate 6)

- **APPROVED** — code matches this doc on: layering (routes wiring-only), CORS allow-list, HMAC session gate, server-only secrets, rate-limit guards, singleton Chroma/embeddings, env contract, Render 1-worker/free-tier sizing. File:line evidence: `apps/api/src/health_api/middleware/cors.py:7-14`, `apps/api/src/health_api/core/config.py:11-22`, `apps/web/middleware.ts:22-47`, `apps/web/src/app/api/analyze-report/route.ts:6-15`, `apps/api/src/health_api/core/rate_limit.py:1-20`, `apps/api/src/health_api/db/chroma.py:21-34`, `apps/api/src/health_api/services/rag/embeddings.py:31-40`, `render.yaml:12-21`.
- **NON-BLOCKING** — `docs/backend-architecture.md` describes retired Flask/Firebase/BioMistral stack; superseded by this file, marked for archive (debt DEBT-ARCH-01).
- **SUGGESTION** — CSP still needs unsafe-inline/eval (Next/Tailwind); nonce migration pending regression test (`apps/web/next.config.ts:7-20`) (debt DEBT-ARCH-02).

## 9. Debt register

| ID | Item | Severity | Status |
|---|---|---|---|
| DEBT-ARCH-01 | `docs/backend-architecture.md` stale (Flask+Firebase+BioMistral); move to `archive/` or rewrite pointer | NON-BLOCKING | filed |
| DEBT-ARCH-02 | CSP unsafe-inline/unsafe-eval; migrate to nonces after regression test | SUGGESTION | filed |
| DEBT-ARCH-03 | Rate limiter per-process (N× quota with N workers); Redis if exactness matters | SUGGESTION | filed, acceptable at 1 worker |
| DEBT-ARCH-04 | Render ephemeral disk: Chroma (49M) + hospital CSV lost per deploy; re-ingest runbook or paid disk | NON-BLOCKING | filed, documented in §3/§4 |
| DEBT-ARCH-05 | Mid-stream LLM failover raises (tokens already yielded); client must handle truncated SSE | SUGGESTION | filed |
