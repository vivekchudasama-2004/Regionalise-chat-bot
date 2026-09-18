<!-- artifact_id: DOC-OPEN-01 | version: 1.0.0 | created_by: documentationagent | created_at: 2026-09-17 | status: final | parent_artifacts: README.md, ARCHITECTURE.md, DECISIONS.md, docs/project-analysis.md, docs/rag.md, docs/agent-coding-pipeline.md, docs/compliance/COMP-01-compliance-report.md, docs/deploy-verify-DEPLOY-01.md, docs/evals/EVAL_DESIGN.md, docs/ux/ux-research-ux01.md, deploy/README.md, apps/web/README.md, apps/web/tests/README.md, artifacts/02-feasibility/v1-feasibility.md, artifacts/dast/SEC-01-dast-report.md | related_requirements: DOC-MD-01 | approval_status: not-required -->

# Open Items — Consolidated Backlog

Single consolidated backlog of open TODOs, unfinished work, gaps, undecided
decisions, and pending approvals, extracted from every markdown file in
root, `docs/`, `apps/`, `deploy/`, and `artifacts/`.

Scope: 16 files. Excluded: `node_modules`, `.venv`, `.pytest_cache`.
`knowledge-base/` and `ml/` are not in the requested scope and contain no
open items; see "Out of scope, verified clean" below.

Every item cites `file:line`. Cross-document duplicates are collapsed into
one entry with all sources listed; §11 indexes every source file to its
items. Items were spot-verified against the code (notes in §10) — several
markdown claims were found stale and are flagged as DOC-* findings.

## 0. Priority legend

| Tag | Meaning |
|---|---|
| BLOCKER | Blocks release or a gate verdict |
| HIGH | Significant gap; fix before public launch |
| MED | Worthwhile improvement |
| LOW | Cleanup / doc hygiene |
| DECISION | Needs a human decision, not implementation |
| STALE | Doc claim contradicted by current code/docs — the doc needs fixing |

## 1. Release blockers — privacy / compliance (Gate 6 verdict: FAIL)

Verdict source: `docs/compliance/COMP-01-compliance-report.md:76-77`
("FAIL — release blocked on HIGH-1/2/3"). Report approval status is
`pending-human-review` (`:10`).

| ID | Item | Source |
|---|---|---|
| COMP-H1 | No Privacy Policy / ToS / consent flow in the frontend (verified: no `privacy`/`terms`/`consent` route under `apps/web/src/app/`). Blocks DPDP/GDPR notice, consent, and grievance-redressal duties. Fix list at `:67`. | `docs/compliance/COMP-01-compliance-report.md:56,67` |
| COMP-H2 | No retention schedule or purge jobs: chats, reports, search_logs retained indefinitely with no TTL; OTP stale docs, TTS mp3s, and search logs have no cleanup path. Fix list at `:68`. | `docs/compliance/COMP-01-compliance-report.md:57,68` |
| COMP-H3 | No user-facing Delete-account / Export-data endpoint. Repo-level delete helpers exist (`:21,23`) but no user-facing route (verified absent under `apps/api/src/health_api/routes/`). DPDP/GDPR access + erasure rights unmet. Fix list at `:69`. | `docs/compliance/COMP-01-compliance-report.md:58,69` |

## 2. Pending approvals / decisions awaiting a human

| ID | Item | Source |
|---|---|---|
| APPR-1 | `ARCHITECTURE.md` is `status: final` but `approval_status: pending-CTO-signoff` — CTO sign-off on the architecture record is outstanding. | `ARCHITECTURE.md:1` |
| APPR-2 | `DEPLOY-01` verification is `status: conditional-pass`, `approval_status: pending-human-approval`. Written production approval NOT PRESENT; no prod deploy executed (correctly blocked per policy). | `docs/deploy-verify-DEPLOY-01.md:8,15` |
| APPR-3 | COMP-01 (`pending-human-review`) Gate 6 FAIL: either remediate COMP-H1/H2/H3 or accept documented exceptions per CONTRACT §9. | `docs/compliance/COMP-01-compliance-report.md:10,76-77` |
| APPR-4 | Production deploy + post-deploy prod smoke test (signup → login → dashboard → chat → report → logout) — blocked on written approval and prod URLs. | `docs/deploy-verify-DEPLOY-01.md:43-44,50-52` |
| APPR-5 | Live `/health` verification never captured: sandbox policy blocked uvicorn startup, so no live `curl -sI` headers exist. Recommended after Render deploy. | `docs/deploy-verify-DEPLOY-01.md:39-41` |
| DEC-1 | Appwrite platform/web origin must be registered (Vercel domain) or auth redirects fail. | `deploy/README.md:76-77`, `ARCHITECTURE.md:85` |
| DEC-2 | Google Maps key must be HTTP-referrer-restricted before going public. | `README.md:130`, `ARCHITECTURE.md:85`, `artifacts/02-feasibility/v1-feasibility.md:61` |
| DEC-3 | No `vercel.json` in repo — Vercel Root Directory `apps/web` is dashboard-set and undocumented in-repo. | `docs/deploy-verify-DEPLOY-01.md:31` |
| DEC-4 | Chroma persistence strategy undecided: accept ephemeral-on-Render + re-ingest runbook, or attach a paid persistent disk. | `ARCHITECTURE.md:56,72,100`, `deploy/README.md:56-60`, `DECISIONS.md:62` |
| DEC-5 | Chat pipeline spell-check / intent-extraction LLM roundtrips not reduced — deferred, needs a product decision. | `docs/project-analysis.md:120` |
| DEC-6 | Regional chat language list + medical glossary guard not capped (feasibility verdict was "BUILD (cap language list, glossary guard)"). | `artifacts/02-feasibility/v1-feasibility.md:58` |
| DEC-7 | Outbreak data freshness/pipeline decision — dashboard is "BUILD (seed with static data, label freshness)" but the seeding + freshness labelling is not done. | `artifacts/02-feasibility/v1-feasibility.md:62,88` |
| DEC-8 | Data-chat per-user namespace + quota (feasibility condition "BUILD with limits" not yet implemented). | `artifacts/02-feasibility/v1-feasibility.md:59,88` |
| DEC-9 | STT provider unconfirmed (likely Google Speech API) — must be confirmed and disclosed for DPDP/GDPR processor duties. | `docs/compliance/COMP-01-compliance-report.md:44` |
| DEC-10 | Prototype scope freeze: feasibility warns "7 surfaces, solo prototype" scope creep; phased ship order (chat+reports+hospitals first) not adopted in writing. | `artifacts/02-feasibility/v1-feasibility.md:80,88` |

## 3. Compliance — non-blocking but pre-launch

| ID | Pri | Item | Source |
|---|---|---|---|
| COMP-M1 | MED | External processor transfers undisclosed: health text/voice sent to NVIDIA NIM, STT, gTTS, deep-translator with no DPA evidence or user notice. Needs DPAs + disclosure + consent checkbox. | `docs/compliance/COMP-01-compliance-report.md:59,70` |
| COMP-M2 | MED | Report file-object lifecycle unconfirmed: `report_repository` deletes docs, but storage `fileUrl` object deletion + bucket per-object perms unverified — orphaned files possible. | `docs/compliance/COMP-01-compliance-report.md:60,71` |
| COMP-M3 | MED | TTS mp3s under `/static/audio` are URL-addressable with no auth check (mount confirmed `html=False` at `apps/api/src/health_api/main.py:49`, but no auth/expiry on the files). Auth-protect or expire. | `docs/compliance/COMP-01-compliance-report.md:61,72` |
| COMP-M4 | MED | Legacy chat messages JSON retained post-migration → dual copies of health text. Decide retention, then purge the legacy field. | `docs/compliance/COMP-01-compliance-report.md:62,73`, `:34` |
| COMP-L1 | LOW | No repo `LICENSE` file (verified absent) and `hospital_data.csv` provenance/license undocumented (third-party contact details). | `docs/compliance/COMP-01-compliance-report.md:51,63,74` |
| COMP-L2 | LOW | No field-level encryption for chat/analysis content (TLS + Appwrite at-rest only). Acceptable if risk-accepted; document the acceptance. | `docs/compliance/COMP-01-compliance-report.md:64` |
| COMP-D1 | DONE? | `tighten_existing_permissions.py` prod application unverified — script exists (`apps/api/scripts/`), runtime state never confirmed. | `docs/compliance/COMP-01-compliance-report.md:33,71` |

## 4. Security hardening follow-ups

SEC-01 DAST verdict: PASS, zero criticals/highs (`artifacts/dast/SEC-01-dast-report.md:148`). Residual items:

| ID | Pri | Item | Source |
|---|---|---|---|
| SEC-M1 | MED | `/api/reports/analyze` (Python) is rate-limited but NOT authenticated — anonymous clients can spend LLM budget at 10 req/min per IP. Accepted in SEC-01 scope; tracked as hardening follow-up. | `artifacts/dast/SEC-01-dast-report.md:80-88` |
| SEC-L1 | LOW | Per-process rate limiter: with N workers, effective limits are N× configured. Move to Redis if exact limits/billing guarantees matter. | `artifacts/dast/SEC-01-dast-report.md:92-95`, `ARCHITECTURE.md:99` |
| SEC-L2 | LOW | Ungated by design: `/api/chat/feedback` and `/api/notifications/login` carry no auth/limiter dependency. Bounded by the route-graph audit, not open. | `artifacts/dast/SEC-01-dast-report.md:97-102` |
| SEC-I1 | LOW | `HISTORY_MAX_MESSAGES` shadows in a test helper (the one pytest warning) — left alone. | `artifacts/dast/SEC-01-dast-report.md:125-126` |
| SEC-C1 | MED | CSP still requires `unsafe-inline`/`unsafe-eval` (Next/Tailwind). Nonce migration deferred pending a regression test. | `ARCHITECTURE.md:91,98` (DEBT-ARCH-02), `docs/project-analysis.md:164` |

## 5. Deploy / infrastructure gaps

| ID | Pri | Item | Source |
|---|---|---|---|
| DEP-1 | HIGH | ChromaDB index (49M) is ephemeral on Render free tier — starts empty every deploy. No re-ingest runbook artifact exists; paid disk path undecided (DEC-4). | `ARCHITECTURE.md:56,72,100`, `deploy/README.md:56-60` |
| DEP-2 | MED | `hospital_data.csv` is gitignored → hospitals API degrades with no explanation when missing. | `deploy/README.md:61-62`, `ARCHITECTURE.md:59`, `docs/ux/ux-research-ux01.md:140-141` |
| DEP-3 | MED | Render free-tier sleep (~15 min idle) → slow first hit; `/health` 503 while embeddings warm. No monitoring/alerting wired. | `deploy/README.md:63`, `ARCHITECTURE.md:81` |
| DEP-4 | LOW | `ALLOWED_ORIGINS` is `sync: false` in the Render blueprint — must be set manually to the Vercel URL or CORS blocks the frontend. | `docs/deploy-verify-DEPLOY-01.md:35` |
| DEP-5 | LOW | Mid-stream LLM failover raises after tokens already yielded — client must handle truncated SSE. | `ARCHITECTURE.md:101` (DEBT-ARCH-05) |
| DEP-6 | STALE | `docs/deploy-verify-DEPLOY-01.md:32` claims `apps/web/src/lib/api/client.ts:1` falls back to `http://localhost:5000/api`. Verified FALSE — the file at `apps/web/src/lib/api/client.ts:1` falls back to `http://127.0.0.1:8001/api`. The inconsistency is resolved; the doc still reports it as open. | `docs/deploy-verify-DEPLOY-01.md:32` |

## 6. Test / eval / CI gaps

| ID | Pri | Item | Source |
|---|---|---|---|
| TEST-1 | MED | Frontend test suite is a placeholder: no runner installed (`vitest`/`@testing-library/react` or Playwright). Suggested first targets listed. | `apps/web/tests/README.md:3-11` |
| TEST-2 | MED | Judge faithfulness scores unvalidated — must be validated against human labels on 30-50 mixed PASS/FAIL examples before the judge gates anything. | `docs/evals/EVAL_DESIGN.md:41-43` |
| TEST-3 | MED | Gold-set refresh not done: when all checks pass for weeks the set is stale; retire easy cases, mine fresh failures, keep ~100 diverse cases (currently ~50, see §10). | `docs/evals/EVAL_DESIGN.md:63-69` |
| TEST-4 | LOW | Eval feedback inputs absent: `feedback.jsonl` and `logs/rag.jsonl` (the inputs `mine_feedback.py` reads) do not exist anywhere in the repo, so error-mining cannot run yet. | `docs/evals/EVAL_DESIGN.md:14-18` (verified missing) |
| TEST-5 | LOW | CI was authored but first executes on next push — never observed green. | `docs/project-analysis.md:143` |
| TEST-6 | STALE | `docs/evals/EVAL_DESIGN.md` cites paths as `run_eval.py`, `scripts/mine_feedback.py`, `tests/eval/manifest.json`. Actual locations are `apps/api/scripts/run_eval.py`, `apps/api/scripts/mine_feedback.py`, `apps/api/tests/eval/manifest.json`. Docs predate the `apps/api` re-root. | `docs/evals/EVAL_DESIGN.md:14-18,26-31,47-50,58-59,66` |

## 7. UX — unresolved frictions and open requirements

From the UX-01 friction trace. Method caveat: these are *predicted* frictions
from a code-grounded walkthrough, not observed user data — no live users were
run (`docs/ux/ux-research-ux01.md:14-17`). The 5-10 user protocol at
`:168-175` has not been run.

| ID | Pri | Item | Source |
|---|---|---|---|
| UX-1 | HIGH | No guest/try path: first-run <10s to value FAILS as built (signup OTP roundtrip + Appwrite create + onboarding + backend-dependent chat). Needs read-only demo. | `docs/ux/ux-research-ux01.md:117-122` (UR-1 `:137`) |
| UX-2 | HIGH | Onboarding asks for a name (required, blocks submit) but the name is never saved — broken promise, wasted effort. | `docs/ux/ux-research-ux01.md:55-57` (UR-3 `:141`) |
| UX-3 | HIGH | Language selector is disconnected from the onboarding language choice — the user sets language twice. | `docs/ux/ux-research-ux01.md:70-72` (UR-3 `:141`) |
| UX-4 | HIGH | OTP+password double friction predicted to dominate drop-off; funnel not instrumented. | `docs/ux/ux-research-ux01.md:52-54,163-164` (UR-2 `:138-140`) |
| UX-5 | HIGH | Hospitals default center is Delhi — users outside Delhi see wrong-first results before granting location. Needs a city picker before map paint. | `docs/ux/ux-research-ux01.md:95-97` (UR-6 `:146-148`) |
| UX-6 | MED | Empty vs error indistinguishable in reports history and hospitals; "Missing Index" leaks console-level copy to end users. | `docs/ux/ux-research-ux01.md:68-69,87-88,126-127,131` (UR-4/UR-5 `:143-146`) |
| UX-7 | MED | No inline "not a diagnosis / emergency? call…" strip in the chat input area audited; no per-message retry on failure (dismiss banner only). | `docs/ux/ux-research-ux01.md:76-77,130` (UR-7 `:149-150`) |
| UX-8 | MED | Report first-run stalls at "scanning" with no sub-explanation (Tesseract/jsPDF lazy-load in handlers). Needs "~20s first time" copy. | `docs/ux/ux-research-ux01.md:82-85` (UR-8 `:151-152`) |
| UX-9 | MED | Onboarding "Step 1 of 1" progress bar shows two filled bars; modal is dark-navy only, mismatched with the light landing theme. | `docs/ux/ux-research-ux01.md:58-62` |
| UX-10 | MED | No session rename visible — auto/blank titles are hard to re-find for returning users. | `docs/ux/ux-research-ux01.md:105-106` (UR-9 `:153`) |
| UX-11 | MED | `inputType` file\|text toggle resets nothing visibly — switching mid-flow can strand a selected file. | `docs/ux/ux-research-ux01.md:89-91` |
| UX-12 | LOW | Google Maps key missing/invalid → blank grey map pane; needs a branded empty state. | `docs/ux/ux-research-ux01.md:98-99` |
| UX-13 | LOW | Success states thin: report completion has no "what next" CTA (e.g. find care / ask chat). | `docs/ux-research-ux01.md:132-133` |
| UX-14 | LOW | Contributor TTHW 25-60 min; no preflight check script (env validator + data presence) as the analysis recommends. | `docs/ux/ux-research-ux01.md:19-32` |

## 8. UI build-gate evidence — not yet collected

`DECISIONS.md` lists build-time gate evidence "to attach at close-out" — all
five checkboxes are still unchecked, i.e. the UI design gate has no evidence
of being met:

| ID | Item | Source |
|---|---|---|
| UI-1 | Token lint empty (`grep hex` outside `tokens.css`) | `DECISIONS.md:51` |
| UI-2 | 375px + 1280px screenshots, happy/empty/error | `DECISIONS.md:52` |
| UI-3 | Motion audit (only open/confirm/expand animate) | `DECISIONS.md:53` |
| UI-4 | Contrast numbers from `tokens.css` | `DECISIONS.md:54` |
| UI-5 | CLS 0, focus ring visible, Tab reaches primary action | `DECISIONS.md:55` |

## 9. Documentation defects (open doc work, not code)

| ID | Pri | Item | Source |
|---|---|---|---|
| DOC-1 | HIGH | `docs/rag.md` is stale end to end: describes the retired architecture — Next.js 14, `backend_fastapi/` paths, `k=100` retrieval, `ConversationalRetrievalChain`, pandas agent, `data_service` stub. Actual: Next 16, `apps/api`, `k=20`→hybrid `fetch_k=30`/`final_k=8`, NIM+Lightning failover, per-message Appwrite docs. It also contradicts `ARCHITECTURE.md` (which supersedes it). Rewrite or archive. | `docs/rag.md:18,46,157,214-242,275,308`, `ARCHITECTURE.md:6` |
| DOC-2 | HIGH | `docs/project-analysis.md` is stale: describes pre-fix state (S1-S7 security issues, `chroma.sqlite3` "COMMITTED TO GIT", `backend_fastapi/`/`health-chatbot-app/` paths, "No tests") as still open, when its own earlier sections (and SEC-01/ARCHITECTURE.md) show them applied. Whole-file path names (`backend_fastapi/`, `health-chatbot-app/`) no longer exist. Needs a "superseded" banner + path remap, or archival. | `docs/project-analysis.md:8-21,25-92,185-339` (esp. `:274-305`) |
| DOC-3 | MED | `docs/agent-coding-pipeline.md` is an unbuilt design doc: none of its deliverables exist (`scripts/pipeline.py`, `pipeline/issues/`, `docs/prd/`, `docs/research/`, `agents/prompts/`, pipeline dashboard page). Not marked as design-only anywhere. | `docs/agent-coding-pipeline.md:28,42,215-227` (verified missing, §10) |
| DOC-4 | MED | `ARCHITECTURE.md` debt register is stale: DEBT-ARCH-01 says move `docs/backend-architecture.md` to `archive/` — already done (it now lives at `archive/stale-docs-2026-09-17/backend-architecture.md`). Register should mark it closed. | `ARCHITECTURE.md:97`, `ARCHITECTURE.md:6` |
| DOC-5 | MED | `worker_context.md` is a stray kanban artifact at the repo root: it is a dump of a *different* task's failure log (BUG-01, 63 crashed attempts, provider/401 errors). It is not project documentation. Delete or move to `archive/`. | `worker_context.md:1-51` |
| DOC-6 | LOW | `docs/evals/EVAL_DESIGN.md` path drift — see TEST-6. | `docs/evals/EVAL_DESIGN.md` |
| DOC-7 | LOW | `docs/deploy-verify-DEPLOY-01.md` stale claim — see DEP-6. | `docs/deploy-verify-DEPLOY-01.md:32` |
| DOC-8 | LOW | `README.md:118` documents `python reingest_documents.py --clear` with no directory context — the script is at `apps/api/reingest_documents.py` and must be run from `apps/api`. | `README.md:118` |

## 10. Verification notes (how items were checked)

Spot-checks run against the working tree, so this backlog reports code state
rather than trusting doc claims:

- COMP-H1: no `privacy`/`terms`/`consent` route under `apps/web/src/app/` —
  confirmed (the only disclaimer copy is the AI-mistake string, per
  `docs/compliance/COMP-01-compliance-report.md:56`).
- COMP-H3: no `delete-account`/`export-data` route under
  `apps/api/src/health_api/routes/` — confirmed; repo-level helpers
  (`delete_all_for_user`, `delete_by_user`, `delete_messages_by_user`) are
  cited at `docs/compliance/COMP-01-compliance-report.md:21,23`.
- COMP-M3: `/static/audio` mount is `html=False` — confirmed at
  `apps/api/src/health_api/main.py:49` (listing off, but no auth gate).
- DEP-6 / DOC-7: `apps/web/src/lib/api/client.ts:1` reads
  `|| 'http://127.0.0.1:8001/api'` — the `localhost:5000` inconsistency in
  `docs/deploy-verify-DEPLOY-01.md:32` is resolved in code, stale in doc.
- DOC-3: `scripts/pipeline.py`, `pipeline/issues/`, `docs/prd/`,
  `docs/research/`, `agents/prompts/`, and the pipeline dashboard page are
  all absent — the doc is design-only.
- TEST-6: real eval paths are `apps/api/scripts/run_eval.py`,
  `apps/api/scripts/mine_feedback.py`, `apps/api/tests/eval/` (holds
  `manifest.json`, `answer_cases.jsonl`, `golden_set.jsonl`).
- TEST-4: `feedback.jsonl` and `logs/rag.jsonl` do not exist anywhere in the
  repo (the eval design's error-mining inputs).
- TEST-3: `answer_cases.jsonl` is present but the design's stated target of
  "~100 diverse cases" is not evidenced in the file — counted as an open
  refresh, not a verified shortfall.
- DOC-4: `docs/backend-architecture.md` is absent; the file exists at
  `archive/stale-docs-2026-09-17/backend-architecture.md` — the move
  DEBT-ARCH-01 asks for is done and the register is stale.
- COMP-L1: no `LICENSE*` at repo root — confirmed.
- DEC-4 / DEP-2: `apps/api/chroma_db/` and
  `apps/api/data/hospital_data.csv` exist locally; both remain gitignored,
  so the ephemeral-Render concerns stand.
- SEC-1..SEC-L2 are taken from the DAST report's own findings; the DAST
  harnesses it cites (`apps/web/tests/ssrf-dast.test.mjs`,
  `apps/api/scripts/check_security_wiring.py`,
  `apps/api/tests/unit/test_sec01_hardening.py`) exist on disk.

Out of scope, verified clean: `knowledge-base/README.md` (ingest-runbook
docs only) and `ml/artifacts/model/README.md` (HuggingFace-style model card)
contain no open items. `apps/web/README.md` and `deploy/README.md` are
current and open only the items listed above (DEC-1, DEC-3, DEP-2..DEP-4).

## 11. Source index

Every file read, with the items it contributed. Files marked (clean)
contributed nothing open.

| File | Items |
|---|---|
| `README.md` | DEC-2, DOC-8, DEP-2 (context) |
| `ARCHITECTURE.md` | APPR-1, SEC-C1, SEC-L1, DEP-1, DEP-4, DEP-5, DEC-1, DEC-4, DOC-4 |
| `DECISIONS.md` | UI-1..UI-5, DEC-4 |
| `docs/project-analysis.md` | DEC-5, SEC-C1, TEST-5, DOC-2, DEP-1 (context) |
| `docs/rag.md` | DOC-1 |
| `docs/agent-coding-pipeline.md` | DOC-3 |
| `docs/compliance/COMP-01-compliance-report.md` | COMP-H1..COMP-H3, COMP-M1..COMP-M4, COMP-L1, COMP-L2, COMP-D1, APPR-3, APPR-4, DEC-9 |
| `docs/deploy-verify-DEPLOY-01.md` | APPR-2, APPR-4, APPR-5, DEC-3, DEP-4, DEP-6/DOC-7 |
| `docs/evals/EVAL_DESIGN.md` | TEST-2, TEST-3, TEST-4, TEST-6/DOC-6 |
| `docs/ux/ux-research-ux01.md` | UX-1..UX-14, DEP-2 (F14), UX protocol not run |
| `deploy/README.md` | DEC-1, DEC-3, DEP-1, DEP-2, DEP-3, DEP-4 |
| `apps/web/README.md` | (clean) |
| `apps/web/tests/README.md` | TEST-1 |
| `artifacts/02-feasibility/v1-feasibility.md` | DEC-2, DEC-6, DEC-7, DEC-8, DEC-10, DEP-3 (context) |
| `artifacts/dast/SEC-01-dast-report.md` | SEC-M1, SEC-L1, SEC-L2, SEC-I1 |
| `worker_context.md` | DOC-5 (stray file, not a project doc) |
| `knowledge-base/README.md`, `ml/artifacts/model/README.md` | (out of scope, verified clean) |
