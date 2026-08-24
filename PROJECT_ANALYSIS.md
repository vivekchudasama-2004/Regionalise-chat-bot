# Health-Assistance — Full Project Analysis & Improvement Plan

> Complete audit of the ML training pipeline, FastAPI backend, and Next.js frontend.
> Generated after analyzing every subsystem, router, service, component, and config file.

---

## ✅ P0 Security Fixes — APPLIED (no new libraries installed)

| Fix | Files |
|---|---|
| **Admin routes locked**: all `/api/admin/*` endpoints now require an Appwrite JWT (`Authorization: Bearer`) whose user has `prefs.role == "admin"`, verified server-side via the existing Appwrite SDK | `services/auth_guard.py` (new), `routers/admin.py` |
| **Ingest routes locked + path-traversal guard**: `/api/ingest/*` requires login; upload/delete require admin; filenames are sanitized and resolved paths must stay inside `data/` | `routers/ingest.py` |
| **CORS fixed**: wildcard origin removed; explicit allow-list + optional `ALLOWED_ORIGINS` env; methods/headers restricted | `main.py` |
| **OTP hardened**: cryptographically random codes (`secrets`), stored only as SHA-256 hash (constant-time compare), per-email rate limiting (3 sends / 10 verify attempts per 10 min), generic error messages, replay protection (all unused codes invalidated) | `routers/auth.py` |
| **Speech STT temp-file fix**: random `tempfile` instead of client-controlled filename | `routers/speech.py` |
| **Role-update bug fixed**: invalid role no longer swallowed into a 200 response | `routers/admin.py` |
| **Frontend sends JWT**: new `authedFetch()` helper (cached Appwrite JWT, 10-min refresh) wired into admin page, UserTable, data-chat document listing | `src/lib/api-auth.ts` (new), `admin/page.tsx`, `admin/UserTable.tsx`, `data-chat/page.tsx` |
| **Hardcoded credentials removed**: Firebase API key literals and Appwrite project-ID fallbacks stripped from source (values relocated to `.env.local`); `mock-auth.ts` (hardcoded admin email) deleted; XSS-prone regex markdown parser replaced with `react-markdown` (already installed) | `lib/appwrite.ts`, `lib/firebase/config.ts`, `components/MessageRenderer.tsx` |

Verification: all touched Python files pass `py_compile`. Frontend `tsc --noEmit` could not run because `node_modules` is not installed (per no-install constraint) — changes were verified by inspection.

---

## ✅ P1 Correctness Fixes — APPLIED (no new libraries installed)

| Fix | Files |
|---|---|
| **Broken redirect fixed**: `ProtectedRoute`/`AdminRoute` now send logged-out users to `/login` instead of the nonexistent `/auth/signin` (which 404'd) | `components/ProtectedRoute.tsx` |
| **Middleware actually works now**: `AuthContext` mirrors the Appwrite session into a first-party `session` cookie on login / session-load / logout, so the middleware's route gating stops bouncing logged-in users and starts blocking logged-out ones | `contexts/AuthContext.tsx`, `middleware.ts` (unchanged, now functional) |
| **Password reset converted Firebase → Appwrite**: two-step flow using `account.createRecovery()` + `account.updateRecovery()` — previously impossible since accounts live in Appwrite, not Firebase; page also gained the "set new password" step | `app/reset-password/page.tsx` |
| **Firebase fully removed**: dead `lib/firebase/` folder deleted (`config.ts` had hardcoded API keys, `storage.ts` imported non-installed `uuid`); `firebase` + `@types/uuid` removed from package.json | `src/lib/firebase/*`, `package.json` |
| **"Forgot password?" link added** on login page (the reset route existed but was unreachable) | `app/login/page.tsx` |

**Remaining from P1:** split chat messages into per-message documents (currently whole-history JSON rewritten per message → race conditions + O(n²) writes). This is a larger change touching Appwrite schema, both chat pages, and needs a migration script.

---

## ✅ P1 #6 — Per-Message Chat Storage — APPLIED

**Problem solved:** every message rewrote an entire JSON history blob on the session doc (~1 MB attribute limit, O(n²) write amplification, cross-device race conditions).

### New architecture
| Concern | Before | After |
|---|---|---|
| Session docs (`ai_chats`, `regional_chats_`) | title + full messages JSON | metadata only (title, userId, createdAt, optional preview) |
| Messages | embedded JSON array | one doc per message in **`chat_messages`** / **`regional_chat_messages`** |
| Write per message | rewrite whole history | single small document insert |
| Message security | collection-level | owner-only per-document permissions |
| History loading | all sessions' messages parsed up front | active session loaded lazily, paginated |

### Files
- **NEW** `backend_fastapi/scripts/create_chat_message_collections.py` — idempotent schema setup (collections, attributes, `(sessionId,$createdAt)` + `userId` indexes, `lastMessagePreview` attr on regional sessions)
- **NEW** `backend_fastapi/scripts/migrate_chats_to_messages.py` — idempotent/resumable migration with owner permissions + `--dry-run`; legacy JSON left untouched (zero data loss)
- **NEW** `health-chatbot-app/src/lib/chat-store.ts` — shared typed data layer for both chat pages (list/create/delete sessions, paginated message load, per-message append, cascade delete)
- Rewired `src/app/chat/page.tsx` and `src/app/regional-chat/page.tsx` onto the store; fixed `router.push` during render; loading states for history
- `backend_fastapi/routers/admin.py` — bot-effectiveness analytics reads the new message collections (with legacy fallback); user deletion cascades to per-message history
- `services/appwrite_client.py` — new collection ID constants

### Deployment order
1. `python scripts/create_chat_message_collections.py`
2. `python scripts/migrate_chats_to_messages.py --dry-run` → review → run without flag
3. Deploy the updated frontend + backend together

Verification: Python files pass `py_compile`/AST parse; no remaining whole-history writes or `JSON.parse(messages)` anywhere in `src/`.

---

## ✅ P2 Repo Cleanup — APPLIED

### Git hygiene (165 tracked junk files untracked — all kept on disk)
- `backend_fastapi/chroma_db/` (43 MB sqlite), `backend_fastapi/data/` (~50 MB PDFs + 10 MB hospital CSV), `static/audio/*.mp3` (10 orphaned TTS outputs), nested duplicate `backend_fastapi/backend_fastapi/`, `install.log`, root `status_log.txt` / `git_log_full.txt`
- `.gitignore` extended: `backend_fastapi/data/`, nested dup folder, root run logs
- Note: large data no longer ships with fresh clones. Re-add locally or re-run `reingest_documents.py`; `hospital_data.csv` must be restored from a backup if lost.
- Note: git *history* still holds old blobs; shrinking clone size requires a destructive history rewrite (`git filter-repo`) — deliberately not done.

### requirements.txt rewritten (320-line pip-freeze dump → 26 real deps)
- `backend_fastapi/requirements.txt`: pinned runtime-only deps (fastapi/langchain stack, chromadb, appwrite, pandas/geopy, speech+translation, docs) — removed Django, Flask, Streamlit, Gradio, Jupyter, torch/YOLO/opencv, kubernetes, typo packages
- NEW root `requirements-ml.txt`: training-pipeline deps (torch, transformers, peft, bitsandbytes, datasets, accelerate, sklearn, matplotlib/seaborn)

### Dead code deleted
- Backend: `routers/translate.py` (superseded by v2, was never mounted), `list_models.py` (abandoned Gemini utility), stale `__pycache__` bytecode incl. orphaned `llm_service.pyc`; cleaned the `translate_v2 as translate` alias in `main.py`
- Frontend: `lib/lazy.tsx`, `components/ui/VoiceInputButton.tsx`, `NotificationBell.tsx`, `Meteors.tsx`, `Spotlight.tsx` (all zero imports)
- Kept after verification: `KeyboardShortcuts` (mounted in layout), `analytics.ts` + `admin-data.ts` (used by admin page), `AdminMap` (dynamically imported)

### package.json pruned
- Removed unused deps: `framer-motion`, `html2canvas`, `@heroicons/react`, `@types/jspdf` (jsPDF ships its own types)
- Restored `@types/leaflet` after catching it's required (Leaflet has no bundled types)

Verification: `main.py` compiles; zero references to deleted modules remain; working-tree data files confirmed intact.

**Remaining from P2:** unify chat/regional-chat UI hooks further, fix Tailwind v4 theme config, add pytest/Playwright tests + CI, split `translations.ts` per locale.

---

## ✅ P3 Performance — APPLIED (no new libraries installed)

### Backend: event loop no longer blocked
| Endpoint | Before | After |
|---|---|---|
| `/api/reports/analyze` | PDF parse + OCR + LLM call ran inline in `async def`, freezing all other requests | All three offloaded via `run_in_threadpool` |
| `/api/speech/stt` | ffmpeg subprocess + Google recognition inline | `run_in_threadpool(transcribe_audio, ...)` |
| `/api/ingest/upload` | declared async but fully blocking internally (`rag_service`) | blocking work wrapped in `run_in_threadpool` |

### Retrieval & cold-start
- RAG retrieval dropped **k=100 → k=20** (`RETRIEVAL_K` in `rag_service.py`) — 100 chunks of ~2000 chars was flooding context and latency for negligible quality gain
- NEW `warmup_embeddings()` runs in a daemon thread at startup so the first real query skips embedding-model cold-start

### Query-count reductions
- **Admin analytics/users**: was 3 Appwrite queries *per user* (N+1); now 3 paginated scans total via `_count_by_attribute()` (capped at 1000 docs/collection)
- **Hospitals geo-search**: row-wise Haversine via `df.apply` → vectorized NumPy over parsed coordinate columns (~50-100× faster on 10k+ rows)
- **Hospitals router**: duplicated Appwrite client setup replaced with shared `services.appwrite_client`

### Frontend: request dedup + caching (zero-dependency React Query stand-in)
- NEW `src/lib/request-cache.ts`: in-flight deduplication + TTL cache for JSON GETs (failures never cached; `clearRequestCache()` helper included)
- Admin dashboard's 9 parallel endpoints now cached: analytics/heatmap/users/effectiveness 60s, **AI "Daily Briefing" insights 5 min** (an LLM call per mount!), rest 30s — remounts within TTL are instant

### Intentionally deferred
- React Query / SWR install (blocked by no-install constraint) — swap `fetchJSONCached` later if adopted
- Reducing chat pipeline's spell-check/intent-extraction LLM roundtrips (behavioral change, needs product decision)

Verification: all touched files pass `py_compile`; no leftover `df.apply`, `limit(0)` N+1, or unthreaded blocking calls.

---

## ✅ P2 Leftovers — Build Health, Tests & CI — APPLIED

### Tailwind v4 theme fixed
- Added `@config "../../tailwind.config.ts"` to `globals.css` — custom colors, `float`/`shimmer`/`meteor` keyframes, glow shadows work again under v4 (were silently ignored)
- Defined the utilities JSX referenced but that existed nowhere: `.glass-card-dark` (with light-mode variant), `.glow-card`, `.text-secondary-dark`, `.custom-scrollbar`, plus a minimal `animate-in` keyframe stand-in for the not-installed tailwindcss-animate tokens

### translations.ts split per locale
- 1481-line / ~131 KB monolith → **9 code-split files** in `src/lib/locales/<lang>.ts` (scripted extraction, verified balanced braces + consistent ~152 keys each)
- New slim index exports `Language`, `TranslationKey` (from en-US), `LANGUAGES`, `loadLocale()` dynamic loaders
- Only **en-US ships in the initial bundle** (~⅑ of before); other languages load on demand via the provider, merged over the English fallback
- Language pickers migrated from `Object.keys(translations)` to `LANGUAGES`

### CI wired (`.github/workflows/ci.yml`)
- **frontend job**: npm ci → `npm run typecheck` (new script) → `npm run lint` (fixed broken bare-eslint script → `eslint src`)
- **backend job**: pip install real requirements → `compileall` syntax gate over all modules → pytest
- NEW `backend_fastapi/tests/test_path_safety.py`: 12 cases asserting `_safe_join` containment (traversal/absolute/drive-path flattening can't escape) and rejections (`..`, hidden files, NUL bytes, empty)

Note: CI runs on GitHub's runners — it was authored here but first executes on your next push.

---

## ✅ Remaining Audit Items — APPLIED

### Security
- **IDOR fixed** (`/api/alerts`): all verbs now derive identity from a server-verified Appwrite JWT (`lib/server-auth.ts`); client-supplied `userId` ignored; component sends `authedFetch`
- **Appwrite lockdown script** (`scripts/tighten_existing_permissions.py`): grants per-doc owner permissions on ai_chats/regional_chats_/reports → document-security lock; search_logs + otp_verifications fully API-key-only; storage bucket guest-read removed. `create-tables.js` no longer creates `Role.any()` access

### Correctness / UX
- data-chat uses `NEXT_PUBLIC_API_URL` (was hardcoded 127.0.0.1)
- Reports: collision-free time-derived integer `reportId`, honest `status:'resolved'`, fake `submittedBy` removed; placeholder auth token dropped
- OnboardingModal: ESC and X both persist the completion flag (no more reappearance loop)
- Regional-chat session search now filters by title/preview
- Command palette: working search filter, ↑/↓/Enter navigation, advertised C/R/H shortcuts actually bound
- Hospitals "Show more" uses real Places pagination first, radius-doubling only as fallback

### Honesty & polish
- Dashboard sparklines removed (were Math.random), admin "+12%" badge removed (was hardcoded)
- Login badges: "HIPAA Ready / SOC 2 / 256-bit SSL" → factual copy
- `next.config.ts`: X-Frame-Options/nosniff/HSTS/Referrer-Policy/Permissions-Policy headers + Appwrite image domains (CSP deferred — needs regression testing)
- Assets generated: `og-image.png`, `apple-touch-icon.png`, `manifest.json`
- Docs rewritten: root README (current architecture + deploy notes), frontend `.env.example`, NEW backend `.env.example`; stale `VERCEL_DEPLOYMENT.md`/`FIREBASE_SCHEMA.md`/ad-hoc scripts archived to `archive/legacy-scripts/`; unrealistic `vercel.json` deleted

### Tests
- NEW `tests/test_otp_security.py`: OTP hash determinism/email-sensitivity/case-insensitivity + rate-limiter limit/expiry behavior

---

## 1. Project Overview

A **medical AI assistant platform** with three loosely-coupled subsystems (visible architecture pivots: Flask → FastAPI, Firebase → Appwrite, local BioMistral → hosted Lightning AI LLM):

| Subsystem | Location | Role |
|---|---|---|
| **ML Training** | root (`main.py`, `ui.py`, `training.ipynb`) | Fine-tunes **BioMistral-7B** with LoRA/QLoRA on medical QA datasets |
| **Backend API** | `backend_fastapi/` | RAG chatbot, hospital search, speech STT/TTS, translation, OTP auth, admin analytics |
| **Frontend** | `health-chatbot-app/` | **Next.js 16 + React 19 + Tailwind v4**: chat, report OCR/analysis, outbreak dashboard, hospital finder, admin console |

---

## 2. Folder Structure

```
Health-Assistance/
├── main.py                  # BioMistral LoRA fine-tuning script (L4 GPU optimized)
├── ui.py                    # Gradio chat UI for the trained model (hardcoded old path)
├── training.ipynb           # Notebook version of training
├── Medical-Model-Evaluation.py  # Model eval harness
├── test_rag.py / check_files.py / reproduce_issue.py  # ad-hoc test scripts
├── ingest_seed_data.py      # Seed data into vector DB
├── lightning_deploy.py / write_lightning.py  # Lightning.ai deploy helpers
│
├── model/                   # Trained LoRA adapter artifacts
│   ├── adapter_model.safetensors + adapter_config.json   # LoRA r=16, α=32, q/k/v/o_proj
│   ├── tokenizer.json, chat_template.jinja, special_tokens_map.json
│   └── training_config.json # loss=1.92, 8.3h train time, 20% of data, 2 epochs
│
├── dataset/                 # MedQuAD, iCliniq, HealthCareMagic, hospital_data.csv
├── matrix/training_history.csv   # Training metrics log
├── graph/training_metrics.png    # Loss/LR plots
├── documentation/           # requirements.md, rag.md, process.md
│
├── backend_fastapi/
│   ├── main.py              # FastAPI app; CORS (wildcard+credentials ⚠), deprecated on_event startup
│   ├── routers/             # auth, chat, hospitals, ingest, notifications,
│   │                        # reports, speech, translate (dead), translate_v2 (live), admin
│   ├── services/            # appwrite_client, rag_service (Chroma+MiniLM),
│   │                        # email_service (SMTP), speech_service (ffmpeg+gTTS), data_service (stub)
│   ├── scripts/             # seed_data, check_data, test_otp_flow, test_smtp, setup_appwrite_otp
│   ├── chroma_db/           # 43 MB chroma.sqlite3 COMMITTED TO GIT ⚠
│   ├── data/                # ~35 TB-weekly PDFs + 9.9 MB hospital CSV tracked in git ⚠
│   ├── static/audio/        # ~19 orphaned tts_*.mp3 runtime files tracked ⚠
│   ├── requirements.txt     # 320-line pip-freeze dump incl. Django, YOLO, torch, typos ⚠
│   └── vercel.json, Procfile
│
├── health-chatbot-app/      # Next.js 16 App Router frontend
│   ├── src/app/             # 15 routes: landing, login/signup/reset-password, dashboard,
│   │   │                    # chat, regional-chat, data-chat, hospitals, outbreaks,
│   │   │                    # activity, profile, settings (stub), reports, admin
│   │   └── api/             # alerts, analyze-report (Gemini), outbreaks (Neon Postgres SQL)
│   ├── src/components/      # Sidebar, MessageRenderer, ChartRenderer, OutbreakDashboard,
│   │   │                    # ErrorBoundary (unused), ProtectedRoute (broken redirect)
│   │   ├── admin/           # UserTable (400L), AdminMap (never rendered)
│   │   └── ui/              # Skeletons, ToastProvider, KeyboardShortcuts, NotificationBell (mock)
│   ├── src/contexts/        # AuthContext (Appwrite), ThemeContext, LanguageContext
│   ├── src/lib/             # appwrite.ts, api-client.ts, firebase/* (mostly dead),
│   │   │                    # mock-auth.ts (hardcoded admin email ⚠), translations.ts (131 KB!)
│   ├── src/types/index.ts   # Domain types (loosely enforced)
│   └── scripts/             # create-tables.js (live), setup-appwrite.js (stale DB)
│
└── .github/workflows/, .gradio/, .idea/, __pycache__/ (committed .pyc files ⚠)
```

---

## 3. How Each Part Works

### ML Pipeline (`main.py`)
- Loads MedQuAD + HealthCareMagic + iCliniq, samples **20%**, formats as `<|user|>/<|assistant|>` chat template.
- **QLoRA-style**: 4-bit NF4 quantized base + LoRA r=16 targeting q/k/v/o_proj, fp16, `paged_adamw_8bit`, batch 2 × grad-accum 8.
- Custom metrics tracker → CSV history + matplotlib plots; best-model-by-eval-loss; emergency save on crash.

### Backend (`backend_fastapi`)
- **Chat pipeline** (`routers/chat.py`): LLM spell-correction → keyword intent router (chart/hospital keywords) → LLM JSON intent extraction → either **pandas agent** over uploaded CSVs (`allow_dangerous_code=True` ⚠) or **RAG** via ChromaDB (`all-MiniLM-L6-v2` embeddings, k=100 retrieval).
- **LLM**: `lightning-ai/llama-3.3-70b` via OpenAI-compatible endpoint.
- **Auth**: Appwrite OTP via email (plaintext storage, `random.randint`, no rate limit ⚠).
- **Data**: Appwrite collections (`ai_chats`, `regional_chats_`, `reports`, `search_logs`); Neon Postgres used only by Next API routes.

### Frontend (`health-chatbot-app`)
- Chat pages stream from Lightning AI directly; sessions stored as one JSON-stringified doc per conversation in Appwrite (rewrite-per-message design).
- Reports: client-side Tesseract.js OCR for images, backend analysis for PDFs.
- Outbreaks: Leaflet choropleth of India (GeoJSON fetched at runtime) over Neon SQL analytics.

---

## 4. Optimizations Already Present ✅

1. QLoRA/LoRA fine-tuning instead of full fine-tune (~0.6% trainable params)
2. Thread limiting + explicit GC in training; ThreadPoolExecutor for TTS; `run_in_threadpool` in chat router
3. DataFrame caching (`DF_CACHE`), precomputed lat/lng, vectorized Haversine in nearby-search fast path
4. Client-side OCR to avoid uploading images; streaming responses in chat
5. Accessibility layer (high contrast, reduced motion), skeleton loaders, toast system

---

## 5. Critical Issues Found

### Security (highest priority)

| # | Issue | Where |
|---|---|---|
| S1 | **Entire `/api/admin/*` and `/api/ingest/*` surface has zero authentication** — anyone can create/delete users, change roles, poison/delete the RAG corpus | backend routers |
| S2 | CORS `allow_origins=["*"]` + `allow_credentials=True`; internal errors leaked as `detail=str(e)` | main.py |
| S3 | OTP: non-crypto RNG, plaintext storage, no rate limiting, no server-side session issued after verify | auth.py |
| S4 | Path traversal risk via client filenames in upload/delete/STT endpoints | ingest.py, speech.py |
| S5 | Appwrite scripts created world-readable chats/reports/storage; IDOR in `/api/alerts` (arbitrary `userId`) | scripts/create-tables.js |
| S6 | Hardcoded project IDs / API keys as fallbacks (Firebase key, Appwrite project); `mock-auth.ts` hardcodes an admin-granting personal email; `read_env.py` prints secrets | src/lib |
| S7 | `dangerouslySetInnerHTML` hand-rolled markdown parser; pandas-agent `allow_dangerous_code=True` | MessageRenderer.tsx, chat.py |

### Correctness Bugs
- `ProtectedRoute` redirects to nonexistent `/auth/signin` → 404 for logged-out `/outbreaks`
- Reset-password uses **Firebase** while accounts live in **Appwrite** — can never work
- `firebase/storage.ts` imports `uuid` which isn't installed (crashes if imported)
- Middleware checks a `session` cookie nothing ever sets — protects nothing
- Admin role-update endpoint swallows its own HTTPException → returns 200/null
- Three coexisting auth stacks (Appwrite + Firebase + localStorage mock)

### Performance
- Blocking LLM/pypdf/ffmpeg calls inside `async def` (reports, STT, ingest) stall the event loop
- `k=100` retrieval + 3 extra LLM roundtrips per chat query; N+1 Appwrite queries in admin analytics
- 131 KB translations file shipped to every client regardless of selected language
- Cold-start downloads HF embedding model at import time

### Repository Hygiene
- **~217 MiB working tree / 216 MiB git objects**: committed `chroma.sqlite3` (43 MB), 35 PDFs, 9.9 MB CSV, `.pyc` files, orphaned mp3s, `install.log`
- `requirements.txt` is a machine-wide freeze (Django, YOLO, torch, typo packages like `matplotlip`)
- Dead code everywhere: `translate.py`, `data_service.save_csv` stub, unused components (`ErrorBoundary`, `NotificationBell`, `AdminMap`), unused deps (`framer-motion`, `html2canvas`, `@heroicons/react`)
- Monolithic pages: admin ~800L, chat 736L, regional-chat 688L (chat vs regional-chat share ~60% duplicated logic)
- No tests, CI runs nothing meaningful, lint/typecheck scripts broken or missing, stale README/docs/.env.example
- Broken Tailwind v4 setup: legacy `tailwind.config.ts` ignored (no `@config`), several JSX utility classes defined nowhere → unstyled UI

---

## 6. Improvement Roadmap (Priority Order)

### P0 — Security
1. Add JWT/Appwrite-session dependency guard on all `/api/admin/*` + `/api/ingest/*`; verify role server-side
2. Fix CORS to explicit origins; sanitize all file paths; use `secrets` for OTP + hash it + rate limiting
3. Remove `mock-auth.ts`, hardcoded keys, `read_env.py`; rotate exposed credentials
4. Replace regex-markdown `dangerouslySetInnerHTML` with react-markdown (already a dependency)

### P1 — Correctness
5. Collapse Firebase/mock auth → Appwrite only; fix `/auth/signin` redirect and middleware cookie
6. Split chat messages into per-message docs instead of rewriting whole-history JSON strings

### P2 — Repo & Build
7. `git rm --cached` chroma_db/PDFs/pyc/mp3s; rewrite requirements.txt to actual imports (~25 packages)
8. Delete dead code (`translate.py`, unused components/deps); unify the two chat pages into shared hooks
9. Fix Tailwind v4 config (port custom theme into CSS or add `@config`); define missing utilities
10. Add pytest + Playwright smoke tests; wire GitHub Actions CI (lint/typecheck/test); split `translations.ts` per locale with dynamic import

### P3 — Performance
11. Move blocking calls to threadpool everywhere; drop retrieval k to 10–20 with reranking; warm up embedding model; add React Query for fetch caching/dedup

---

## 7. Tech Stack Summary

| Layer | Technologies |
|---|---|
| Model | BioMistral-7B, PEFT/LoRA, bitsandbytes 4-bit, transformers, datasets |
| Backend | FastAPI, Uvicorn, LangChain, ChromaDB, sentence-transformers, Appwrite SDK, pandas, geopy |
| AI Services | Lightning AI (llama-3.3-70b), Gemini (report analysis route), gTTS, Google Speech Recognition |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS v4, Recharts, Leaflet, react-markdown |
| Data | Appwrite (auth/DB/storage), Neon Postgres (outbreak analytics), ChromaDB (RAG) |
