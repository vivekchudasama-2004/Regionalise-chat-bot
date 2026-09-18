artifact_id: DEPLOY-01-verify-001
version: 1.0.0
created_by: deploymentagent
created_at: 2026-09-16T07:30:00+05:30
status: conditional-pass
parent_artifacts: []
related_requirements: [DEPLOY-01]
approval_status: pending-human-approval

# DEPLOY-01: Render + Vercel Deploy Verification

## Verdict: CONDITIONAL PASS (config verified + drift fixed; live prod checks need human approval + prod URLs)

Gate 12 checklist:
- [ ] Written approval verified — NOT PRESENT. No production approval found on task; no prod deploy executed (correctly blocked per policy).
- [x] Health endpoint defined and correct (`GET /health`, 200 core-ok / 503 degraded) — static verify only.
- [x] Rollback ready — Render auto-deploy per-push; rollback = Render dashboard revert to prior deploy; Vercel instant rollback to prior deployment. No migration involved.

## 1. render.yaml (512MB / 1 worker) — PASS (after drift fix)
- `render.yaml`: plan free, `rootDir: apps/api`, `buildCommand: bash build.sh`,
  `startCommand: uvicorn health_api.main:app --host 0.0.0.0 --port $PORT --workers 1`, `healthCheckPath: /health`. Correct.
- `apps/api/Dockerfile`: `--workers 1`, binds `${PORT:-8001}`, no torch (nim embeddings). Correct.
- DRIFT FIXED (were `--workers 2` / `-w 2`, would OOM on 512MB free tier):
  - `apps/api/build.sh` comment -> workers 1
  - `apps/api/Procfile` -> workers 1
  - `apps/api/app.yaml` gunicorn `-w 2` -> `-w 1`
  - `deploy/README.md` settings table -> workers 1
- `deploy/README.md` free-tier notes confirm `EMBEDDING_PROVIDER=nim` + `EMBEDDING_MODEL=nvidia/nv-embedqa-e5-v5`.

## 2. Vercel root apps/web — PASS (docs)
- No `vercel.json` in repo (dashboard-set Root Directory). `deploy/README.md` instructs Root Directory `apps/web`, build `npm run build` (matches `apps/web/package.json` scripts, next 16.3.2).
- Note: `apps/web/src/lib/api/client.ts:1` falls back to `http://localhost:5000/api` while every other caller uses `http://127.0.0.1:8001/api`. Minor inconsistency, flagged not fixed (out of deploy scope).

## 3. Env vars — PASS (static)
- `ALLOWED_ORIGINS`: backend `config.allowed_origins()` allow-lists localhost:3000 + comma-separated env; `cors.py` explicit origins, `allow_credentials=True`, never `*`. Render blueprint marks it `sync: false` (must set to Vercel URL). Vercel side documented.
- `NEXT_PUBLIC_API_URL`: public client-side var, used across chat/admin/data-chat/regional-chat pages with local fallback; `.env.example` default `http://127.0.0.1:8001/api`. Must be set on Vercel to `https://<service>.onrender.com/api`.
- `DATABASE_URL` server-only: CONFIRMED. Only referenced in `apps/web/src/lib/db/neon.ts`, imported solely by server routes `app/api/alerts/route.ts` and `app/api/outbreaks/route.ts`. No `NEXT_PUBLIC_` prefix, never imported by client components. `GEMINI_API_KEY` likewise server-only.

## 4. Health /health — STATIC PASS, LIVE GAP
- `apps/api/src/health_api/main.py:58` `GET /health`: checks vectorstore count (threadpool), embeddings warm flag, cached (60s) LLM probe; 200 `{status: ok}` when core ok, else 503 `{status: degraded}`. GZip excludes small/streaming payloads. Matches Render `healthCheckPath: /health`.
- LIVE GAP: could not start uvicorn in this sandbox (terminal policy blocked `python -c` probe and `pip show` misclassified). No live `curl -sI` headers captured. Recommend: after Render deploy, run `curl -sI https://<service>.onrender.com/health` (expect 200 + gzip/content-type headers).

## 5. Prod smoke (signup->login->dashboard->chat->report->logout) — BLOCKED, needs human
- No prod URLs provided, no production approval on this task. Per policy no prod deploy or prod-data touch without written human approval. Smoke must run post-approval against live Vercel + Render URLs.

## Risks / if approved / if rejected
- Approving prod deploy with current state: low config risk (workers/env verified statically); residual risk is no live health proof yet.
- Rejecting/delaying: stays on local-only; no user impact.

## Recommendation for orchestrator/human
1. Approve Render blueprint deploy + Vercel project wiring (root `apps/web`) with envs per `.env.example` files.
2. Post-deploy: `curl -sI <render>/health` must be 200; run full smoke; keep prior Render/Vercel deploys pinned as rollback targets.
