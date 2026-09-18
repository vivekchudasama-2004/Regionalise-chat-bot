<!-- artifact_id: DOC-OPEN-02 | version: 1.0.0 | created_by: documentationagent | created_at: 2026-09-17 | status: final | parent_artifacts: README.md, ARCHITECTURE.md, DECISIONS.md, docs/project-analysis.md, docs/rag.md, docs/agent-coding-pipeline.md, docs/compliance/COMP-01-compliance-report.md, docs/deploy-verify-DEPLOY-01.md, docs/evals/EVAL_DESIGN.md, docs/ux/ux-research-ux01.md, docs/open-items.md, deploy/README.md, apps/web/README.md, apps/web/tests/README.md, knowledge-base/README.md, ml/artifacts/model/README.md, artifacts/02-feasibility/v1-feasibility.md, artifacts/dast/SEC-01-dast-report.md | related_requirements: DOC-02 | approval_status: not-required -->

# OPEN_ITEMS.md — Health-Assistance consolidated backlog

Single backlog of every unfinished item, TODO, gap, undecided decision, and
pending approval found while reading **all 20 markdown files** in scope
(root, `docs/`, `apps/web`, `deploy/`, `artifacts/`, plus the adjacent
`knowledge-base/` and `ml/` doc files). Excluded: `node_modules`, `.venv`,
`.pytest_cache`, `archive/` (archived by definition), `.github/` templates.

Every item cites `file:line`. Cross-document duplicates are collapsed into
one entry listing every source. §11 indexes each source file to its items.

**This is the authoritative backlog.** It supersedes `docs/open-items.md`
(artifact DOC-OPEN-01, the first pass over the same file set) — see DOC-9.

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
("FAIL — release blocked on HIGH-1/2/3"). The report itself is still
`approval_status: pending-human-review` (`:10`).

| ID | Item | Source |
|---|---|---|
| COMP-H1 | No Privacy Policy / ToS / consent flow. **Verified:** `apps/web/src/app/` contains activity, admin, api, chat, dashboard, data-chat, hospitals, login, outbreaks, profile, regional-chat, reports, reset-password, settings, signup — no `privacy`/`terms`/`consent` route. Blocks DPDP notice, consent, and grievance-redressal duties. Fix list at `:67`. | `docs/compliance/COMP-01-compliance-report.md:56,67` |
| COMP-H2 | No retention schedule or purge jobs: chats, reports, search_logs retained indefinitely with no TTL; stale OTP docs, TTS mp3s, and search logs have no cleanup path. Fix list at `:68`. | `docs/compliance/COMP-01-compliance-report.md:57,68` |
| COMP-H3 | No user-facing Delete-account / Export-data endpoint. Repo-level helpers exist (`delete_all_for_user`, `delete_by_user`, `delete_messages_by_user` — cited at `:21`, and `delete_by_user` at `:23`) but **verified:** no matching route in `apps/api/src/health_api/routes/` (admin, auth, chat, hospital, ingest, notification, report, speech, translate). DPDP/GDPR access + erasure rights unmet. Fix list at `:69`. | `docs/compliance/COMP-01-compliance-report.md:58,69` |

## 2. Pending approvals / decisions awaiting a human

| ID | Item | Source |
|---|---|---|
| APPR-1 | `ARCHITECTURE.md` is `status: final` but `approval_status: pending-CTO-signoff` — the architecture record has no CTO sign-off. | `ARCHITECTURE.md:1` |
| APPR-2 | DEPLOY-01 verification is `status: conditional-pass`, `approval_status: pending-human-approval`. Written production approval NOT PRESENT; no prod deploy executed (correctly blocked per policy). | `docs/deploy-verify-DEPLOY-01.md:8,15` |
| APPR-3 | COMP-01 (`pending-human-review`) Gate 6 FAIL: either remediate COMP-H1/H2/H3 or accept documented exceptions per CONTRACT §9. | `docs/compliance/COMP-01-compliance-report.md:10,76-77` |
| APPR-4 | Production deploy + post-deploy prod smoke test (signup → login → dashboard → chat → report → logout) — blocked on written approval and prod URLs. | `docs/deploy-verify-DEPLOY-01.md:43-44,50-52` |
| APPR-5 | Live `/health` verification never captured: sandbox policy blocked uvicorn startup, so no live `curl -sI` headers exist. Recommended after the Render deploy. | `docs/deploy-verify-DEPLOY-01.md:39-41` |
| DEC-1 | Appwrite platform/web origin must be registered (Vercel domain) or auth redirects fail. | `deploy/README.md:76-77`, `ARCHITECTURE.md:85` |
| DEC-2 | Google Maps key must be HTTP-referrer-restricted before going public. | `README.md:130`, `ARCHITECTURE.md:85`, `artifacts/02-feasibility/v1-feasibility.md:61` |
| DEC-3 | No `vercel.json` in repo — **verified absent** at both root and `apps/web`. The Vercel Root Directory `apps/web` is dashboard-set and undocumented in-repo. | `docs/deploy-verify-DEPLOY-01.md:31`, `deploy/README.md:68` |
| DEC-4 | Chroma persistence strategy undecided: accept ephemeral-on-Render + re-ingest runbook, or attach a paid persistent disk. | `ARCHITECTURE.md:56,72,100`, `deploy/README.md:56-60`, `DECISIONS.md:62` |
| DEC-5 | Chat pipeline spell-check / intent-extraction LLM roundtrips not reduced — deferred, needs a product decision. | `docs/project-analysis.md:120` |
| DEC-6 | Regional chat language list + medical glossary guard not capped (feasibility verdict was "BUILD (cap language list, glossary guard)"). | `artifacts/02-feasibility/v1-feasibility.md:58` |
| DEC-7 | Outbreak data freshness/pipeline decision — verdict was "BUILD (seed with static data, label freshness)" but neither seeding nor freshness labelling is done. | `artifacts/02-feasibility/v1-feasibility.md:62,88` |
| DEC-8 | Data-chat per-user namespace + quota (feasibility condition "BUILD with limits" not yet implemented). | `artifacts/02-feasibility/v1-feasibility.md:59,88` |
| DEC-9 | STT provider unconfirmed (likely Google Speech API) — must be confirmed and disclosed for DPDP/GDPR processor duties. | `docs/compliance/COMP-01-compliance-report.md:44` |
| DEC-10 | Prototype scope freeze: feasibility warns "7 surfaces, solo prototype" scope creep; the phased ship order (chat+reports+hospitals first) is not adopted in writing. | `artifacts/02-feasibility/v1-feasibility.md:80,88` |
| DEC-11 | Free-tier sustainability: feasibility flags Render 512MB / ephemeral disk / 30-day Postgres expiry and says "attach paid disk/DB before any pilot." The pilot-readiness decision (stay free vs. pay) is unmade. | `artifacts/02-feasibility/v1-feasibility.md:77` |

## 3. Compliance — non-blocking but pre-launch

| ID | Pri | Item | Source |
|---|---|---|---|
| COMP-M1 | MED | External processor transfers undisclosed: health text/voice sent to NVIDIA NIM, STT, gTTS, deep-translator with no DPA evidence or user notice. Needs DPAs + disclosure + consent checkbox. | `docs/compliance/COMP-01-compliance-report.md:59,70` |
| COMP-M2 | MED | Report file-object lifecycle unconfirmed: `report_repository` deletes docs, but storage `fileUrl` object deletion + bucket per-object perms unverified — orphaned files possible. | `docs/compliance/COMP-01-compliance-report.md:60,71` |
| COMP-M3 | MED | TTS mp3s under `/static/audio` are URL-addressable with no auth check. **Verified:** mount confirmed `html=False` at `apps/api/src/health_api/main.py:49` (listing off, no auth gate). Auth-protect or expire. | `docs/compliance/COMP-01-compliance-report.md:61,72` |
| COMP-M4 | MED | Legacy chat messages JSON retained post-migration → dual copies of health text. Decide retention, then purge the legacy field. | `docs/compliance/COMP-01-compliance-report.md:62,73`, `:34` |
| COMP-L1 | LOW | No repo `LICENSE` file — **verified absent** at repo root. `hospital_data.csv` provenance/license undocumented (third-party contact details). | `docs/compliance/COMP-01-compliance-report.md:51,63,74` |
| COMP-L2 | LOW | No field-level encryption for chat/analysis content (TLS + Appwrite at-rest only). Acceptable if risk-accepted; document the acceptance. | `docs/compliance/COMP-01-compliance-report.md:64` |
| COMP-D1 | DONE? | `tighten_existing_permissions.py` prod application unverified — script exists at `apps/api/scripts/`, runtime state never confirmed. | `docs/compliance/COMP-01-compliance-report.md:33,71` |

## 4. Security hardening follow-ups

SEC-01 DAST verdict: **PASS**, zero criticals/highs (`artifacts/dast/SEC-01-dast-report.md:148`). Residual items:

| ID | Pri | Item | Source |
|---|---|---|---|
| SEC-M1 | MED | `/api/reports/analyze` (Python) is rate-limited but NOT authenticated — anonymous clients can spend LLM budget at 10 req/min per IP. Accepted in SEC-01 scope; tracked as a hardening follow-up. | `artifacts/dast/SEC-01-dast-report.md:80-88` |
| SEC-L1 | LOW | Per-process rate limiter: with N workers, effective limits are N× configured. Move to Redis if exact limits/billing guarantees matter. | `artifacts/dast/SEC-01-dast-report.md:92-95`, `ARCHITECTURE.md:99` |
| SEC-L2 | LOW | Ungated by design: `/api/chat/feedback` and `/api/notifications/login` carry no auth/limiter dependency. Bounded by the route-graph audit, not open. | `artifacts/dast/SEC-01-dast-report.md:97-102` |
| SEC-I1 | LOW | `HISTORY_MAX_MESSAGES` shadows in a test helper (the one pytest warning) — left alone. | `artifacts/dast/SEC-01-dast-report.md:125-126` |
| SEC-C1 | MED | CSP still requires `unsafe-inline`/`unsafe-eval` (Next/Tailwind). Nonce migration deferred pending a regression test. | `ARCHITECTURE.md:91,98` (DEBT-ARCH-02), `docs/project-analysis.md:164` |

## 5. Deploy / infrastructure gaps

| ID | Pri | Item | Source |
|---|---|---|---|
| DEP-1 | HIGH | ChromaDB index (**49M** on disk) is ephemeral on Render free tier — starts empty every deploy. No re-ingest runbook artifact exists; paid disk path undecided (DEC-4). | `ARCHITECTURE.md:56,72,100`, `deploy/README.md:56-60` |
| DEP-2 | MED | `hospital_data.csv` is gitignored → hospitals API degrades with no explanation when missing. **Verified:** the file exists locally at `apps/api/data/hospital_data.csv`. | `deploy/README.md:61-62`, `ARCHITECTURE.md:59`, `docs/ux/ux-research-ux01.md:140-141`, `README.md:92` |
| DEP-3 | MED | Render free-tier sleep (~15 min idle) → slow first hit; `/health` 503 while embeddings warm. No monitoring/alerting wired. | `deploy/README.md:63`, `ARCHITECTURE.md:81` |
| DEP-4 | LOW | `ALLOWED_ORIGINS` is `sync: false` in the Render blueprint — must be set manually to the Vercel URL or CORS blocks the frontend. | `docs/deploy-verify-DEPLOY-01.md:35`, `deploy/README.md:44-45` |
| DEP-5 | LOW | Mid-stream LLM failover raises after tokens already yielded — client must handle truncated SSE. | `ARCHITECTURE.md:101` (DEBT-ARCH-05) |
| DEP-6 | STALE | `docs/deploy-verify-DEPLOY-01.md:32` claims `apps/web/src/lib/api/client.ts:1` falls back to `http://localhost:5000/api`. **Verified FALSE** — the file reads `|| 'http://127.0.0.1:8001/api'`. Resolved in code; the doc still reports it as open. | `docs/deploy-verify-DEPLOY-01.md:32` |

## 6. Test / eval / CI gaps

| ID | Pri | Item | Source |
|---|---|---|---|
| TEST-1 | MED | Frontend test suite is a placeholder: no runner installed (`vitest`/`@testing-library/react` or Playwright). Suggested first targets listed. | `apps/web/tests/README.md:3-11` |
| TEST-2 | MED | Judge faithfulness scores unvalidated — must be validated against human labels on 30-50 mixed PASS/FAIL examples before the judge gates anything. | `docs/evals/EVAL_DESIGN.md:41-43` |
| TEST-3 | MED | Gold-set refresh not done: when all checks pass for weeks the set is stale; retire easy cases, mine fresh failures, keep ~100 diverse cases. **Verified:** `apps/api/tests/eval/answer_cases.jsonl` is 9 lines, not the ~100 the design targets. | `docs/evals/EVAL_DESIGN.md:63-69` |
| TEST-4 | LOW | Eval feedback inputs absent: **verified** — no `feedback.jsonl` or `logs/rag.jsonl` anywhere in the repo, so `mine_feedback.py` cannot run yet. | `docs/evals/EVAL_DESIGN.md:14-18` |
| TEST-5 | LOW | CI was authored but "first executes on next push" — never observed green. | `docs/project-analysis.md:143` |
| TEST-6 | STALE | `docs/evals/EVAL_DESIGN.md` cites `run_eval.py`, `scripts/mine_feedback.py`, `tests/eval/manifest.json`. **Verified actual locations:** `apps/api/scripts/run_eval.py`, `apps/api/scripts/mine_feedback.py`, `apps/api/tests/eval/{manifest.json,answer_cases.jsonl,golden_set.jsonl}`. Docs predate the `apps/api` re-root. | `docs/evals/EVAL_DESIGN.md:14-18,26-31,47-50,58-59,66` |
| TEST-7 | LOW | DAST harnesses exist on disk but are not in CI: `apps/web/tests/ssrf-dast.test.mjs`, `session-dast.test.mjs`, `apps/api/scripts/check_security_wiring.py`, `apps/api/tests/unit/test_sec01_hardening.py` are all run manually (report at `artifacts/dast/SEC-01-dast-report.md:118-123`). | `artifacts/dast/SEC-01-dast-report.md:118-123,138-144` |

## 7. UX — unresolved frictions and open requirements

From the UX-01 friction trace. Method caveat: these are *predicted* frictions
from a code-grounded walkthrough, not observed user data — no live users were
run (`docs/ux/ux-research-ux01.md:14-17`). The 5-10 user protocol at `:168-175`
has not been run.

| ID | Pri | Item | Source |
|---|---|---|---|
| UX-1 | HIGH | No guest/try path: first-run <10s to value FAILS as built (signup OTP roundtrip + Appwrite create + onboarding + backend-dependent chat). Needs read-only demo. | `docs/ux/ux-research-ux01.md:117-122` (UR-1 `:137`) |
| UX-2 | HIGH | Onboarding asks for a name (required, blocks submit) but the name is never saved. **Verified:** `OnboardingModal.tsx:66-68` comment admits `AuthContext` exposes no `updateName` and `account.updateName` is never called. | `docs/ux/ux-research-ux01.md:55-57` (UR-3 `:141`) |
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
| UX-13 | LOW | Success states thin: report completion has no "what next" CTA (e.g. find care / ask chat). | `docs/ux/ux-research-ux01.md:132-133` |
| UX-14 | LOW | Contributor TTHW 25-60 min; no preflight check script (env validator + data presence) as the analysis recommends. | `docs/ux/ux-research-ux01.md:19-32` |

## 8. UI build-gate evidence — not yet collected

`DECISIONS.md` lists build-time gate evidence "to attach at close-out"; all
five checkboxes are still unchecked, i.e. the UI design gate has no evidence
of being met. **Verified:** `apps/web/src/app/tokens.css` exists, so UI-4's
contrast numbers are collectible today.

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
| DOC-1 | HIGH | `docs/rag.md` is stale end to end: describes the retired architecture — Next.js 14, `backend_fastapi/` paths, `k=100` retrieval, `ConversationalRetrievalChain`, pandas agent, `data_service` stub. Actual: Next 16, `apps/api`, hybrid `fetch_k=30`/`final_k=8`, NIM+Lightning failover, per-message Appwrite docs. It also contradicts `ARCHITECTURE.md`, which supersedes it. Rewrite or archive. | `docs/rag.md:18,46,157,214-242,275,282,298,308`, `ARCHITECTURE.md:6` |
| DOC-2 | HIGH | `docs/project-analysis.md` is stale: describes pre-fix state (S1-S7 security issues, `chroma.sqlite3` "COMMITTED TO GIT", `backend_fastapi/`/`health-chatbot-app/` paths, "No tests") as still open, when its own earlier sections (and SEC-01/ARCHITECTURE.md) show them applied. Whole-file path names no longer exist. Needs a "superseded" banner + path remap, or archival. | `docs/project-analysis.md:8-21,25-92,185-339` (esp. `:274-305`) |
| DOC-3 | MED | `docs/agent-coding-pipeline.md` is an unbuilt design doc: **verified missing** — `scripts/pipeline.py`, `pipeline/issues/`, `docs/prd/`, `docs/research/`, `agents/prompts/`, and the pipeline dashboard page are all absent. Not marked as design-only anywhere. | `docs/agent-coding-pipeline.md:28,42,215-227` |
| DOC-4 | MED | `ARCHITECTURE.md` debt register is stale: DEBT-ARCH-01 says move `docs/backend-architecture.md` to `archive/` — **verified done** (it now lives at `archive/stale-docs-2026-09-17/backend-architecture.md`; `docs/backend-architecture.md` no longer exists). Register should mark it closed. | `ARCHITECTURE.md:97`, `ARCHITECTURE.md:6` |
| DOC-5 | MED | `worker_context.md` is a stray kanban artifact at the repo root: a dump of a *different* task's failure log (BUG-01, 63 crashed attempts, provider/401 errors). Not project documentation. Delete or move to `archive/`. | `worker_context.md:1-51` |
| DOC-6 | MED | **All stage artifacts are untracked in git.** `ARCHITECTURE.md`, `DECISIONS.md`, `docs/agent-coding-pipeline.md`, `docs/deploy-verify-DEPLOY-01.md`, `docs/compliance/`, `docs/evals/`, `docs/ux/`, `docs/open-items.md`, `artifacts/` and `worker_context.md` are all uncommitted (verified via `git status` / `git ls-files`). These are the project's gate evidence — if the working tree is lost, the COMP-01 / SEC-01 / DEPLOY-01 verdicts and this backlog go with it. Commit or they do not exist. | verified: `git ls-tree HEAD` lists none of them |
| DOC-7 | LOW | `docs/evals/EVAL_DESIGN.md` path drift — see TEST-6. | `docs/evals/EVAL_DESIGN.md` |
| DOC-8 | LOW | `README.md:118` documents `python reingest_documents.py --clear` with no directory context. The script is at `apps/api/reingest_documents.py` (verified) and must be run from `apps/api` — as `knowledge-base/README.md:24-26` correctly shows. The two docs disagree. | `README.md:118`, `knowledge-base/README.md:24-26` |
| DOC-9 | LOW | `docs/open-items.md` (artifact DOC-OPEN-01) is the first pass of this same backlog and is now superseded by this file. Two backlogs in one repo will drift; delete or move to `archive/`. | `docs/open-items.md:1-3` |
| DOC-10 | LOW | `docs/deploy-verify-DEPLOY-01.md` stale claim — see DEP-6. | `docs/deploy-verify-DEPLOY-01.md:32` |
| DOC-11 | LOW | `ml/artifacts/model/README.md` is the untouched HF template — every section reads "[More Information Needed]". Harmless while ML is CUT from product scope, but it is the repo's only model card; fill it or drop it with the research spike. | `ml/artifacts/model/README.md:25-31,49,204` |
| DOC-12 | LOW | `docs/project-analysis.md:92` lists "add pytest/Playwright tests + CI" under "Remaining from P2" while its own later section (`:138-143`) reports CI as wired — internal contradiction in the same file. | `docs/project-analysis.md:92,138-143` |

## 10. Verification notes (how items were checked)

Spot-checks were run against the working tree, so this backlog reports code
state rather than trusting doc claims. Commands and results:

- COMP-H1 — `ls apps/web/src/app/` → activity, admin, api, chat, dashboard,
  data-chat, hospitals, login, outbreaks, profile, regional-chat, reports,
  reset-password, settings, signup, tokens.css, layout/page/providers.
  No `privacy`/`terms`/`consent` route.
- COMP-H3 — `ls apps/api/src/health_api/routes/` → admin, auth, chat,
  hospital, ingest, notification, report, speech, translate. No
  delete-account/export-data route; helpers cited at COMP-01 `:21,23`.
- COMP-M3 — `apps/api/src/health_api/main.py:49` mounts
  `StaticFiles(directory=..., html=False)`; listing off, no auth gate.
- DEP-6 / DOC-10 — `apps/web/src/lib/api/client.ts:1` reads
  `|| 'http://127.0.0.1:8001/api'`; the `localhost:5000` claim is stale.
- DEC-3 — no `vercel.json` at repo root or in `apps/web`.
- COMP-L1 — no `LICENSE*` at repo root.
- DOC-3 — `scripts/pipeline.py`, `pipeline/issues/`, `docs/prd/`,
  `docs/research/`, `agents/prompts/` all absent; the doc is design-only.
- TEST-6 — real eval paths are `apps/api/scripts/run_eval.py`,
  `apps/api/scripts/mine_feedback.py`, `apps/api/tests/eval/`
  (`manifest.json`, `answer_cases.jsonl`, `golden_set.jsonl`, `_probe_env.py`).
- TEST-4 — `find . -name feedback.jsonl -o -name rag.jsonl` → nothing
  (outside `.venv`).
- TEST-3 — `wc -l apps/api/tests/eval/answer_cases.jsonl` → 9 lines.
- DOC-4 — `docs/backend-architecture.md` absent; present at
  `archive/stale-docs-2026-09-17/backend-architecture.md`. DEBT-ARCH-01 done.
- UX-2 — `OnboardingModal.tsx:66-68`: "AuthContext doesn't expose updateName
  directly… If we want to update name, we'd need to call
  `account.updateName(name)` here too." Never called.
- DEP-1 / DEP-2 — `apps/api/chroma_db/` = 49M on disk;
  `apps/api/data/hospital_data.csv` present. Both remain gitignored, so the
  ephemeral-Render concerns stand.
- TEST-7 / SEC-* — all five DAST harnesses confirmed on disk:
  `apps/web/tests/ssrf-dast.test.mjs`, `session-dast.test.mjs`,
  `apps/api/scripts/check_security_wiring.py`,
  `apps/api/tests/unit/test_sec01_hardening.py`,
  `apps/api/tests/unit/test_security_hardening.py`.
- UI-4 — `apps/web/src/app/tokens.css` exists; contrast numbers collectible.
- DOC-6 — `git ls-tree -r HEAD --name-only` contains none of the stage
  artifacts listed in DOC-6; `git status` shows them as untracked/??.
- DOC-8 — `knowledge-base/README.md:24-26` does `cd apps/api` before
  `python reingest_documents.py`; `README.md:118` does not.

Out of scope, verified clean: `apps/web/README.md` (current, opens only
DEC-3/DEP-2 context), `knowledge-base/README.md` (ingest runbook; correct
cwd, see DOC-8). `ml/artifacts/model/README.md` contains no open items —
it is the unfilled HF template, tracked as DOC-11 on doc-hygiene grounds.
`docs/quick-start.md`, `docs/requirements.md`, `docs/process.md`,
`docs/setup-guide.md`, and `docs/backend-architecture.md` are stale-doc
duplicates already moved to `archive/stale-docs-2026-09-17/` and are not
re-litigated here; the lingering in-tree copies are a symptom of DOC-6.

## 11. Source index

Every file in scope, with the items it contributed. Files marked (clean)
contributed nothing open.

| File | Items |
|---|---|
| `README.md` | DEC-2, DOC-8, DEP-2 (context) |
| `ARCHITECTURE.md` | APPR-1, SEC-C1, SEC-L1, DEP-1, DEP-5, DEC-1, DEC-4, DOC-4, COMP-M3 (context) |
| `DECISIONS.md` | UI-1..UI-5, DEC-4 |
| `docs/project-analysis.md` | DEC-5, SEC-C1, TEST-5, DOC-2, DOC-12, DEP-1 (context) |
| `docs/rag.md` | DOC-1 |
| `docs/agent-coding-pipeline.md` | DOC-3 |
| `docs/compliance/COMP-01-compliance-report.md` | COMP-H1..COMP-H3, COMP-M1..COMP-M4, COMP-L1, COMP-L2, COMP-D1, APPR-3, APPR-4, DEC-9 |
| `docs/deploy-verify-DEPLOY-01.md` | APPR-2, APPR-4, APPR-5, DEC-3, DEP-4, DEP-6/DOC-10 |
| `docs/evals/EVAL_DESIGN.md` | TEST-2, TEST-3, TEST-4, TEST-6/DOC-7 |
| `docs/ux/ux-research-ux01.md` | UX-1..UX-14, DEP-2 (F14), UX protocol not run |
| `docs/open-items.md` | DOC-9 (superseded by this file) |
| `deploy/README.md` | DEC-1, DEC-3, DEP-1, DEP-2, DEP-3, DEP-4 |
| `apps/web/README.md` | (clean) |
| `apps/web/tests/README.md` | TEST-1 |
| `knowledge-base/README.md` | DOC-8 (evidence) |
| `ml/artifacts/model/README.md` | DOC-11 |
| `artifacts/02-feasibility/v1-feasibility.md` | DEC-2, DEC-6, DEC-7, DEC-8, DEC-10, DEC-11, DEP-3 (context) |
| `artifacts/dast/SEC-01-dast-report.md` | SEC-M1, SEC-L1, SEC-L2, SEC-I1, TEST-7 |
| `worker_context.md` | DOC-5 (stray file, not a project doc) |
| `apps/web/src/app/`, `apps/api/src/health_api/routes/`, `git` | DOC-6 (evidence), plus the verifications in §10 |
