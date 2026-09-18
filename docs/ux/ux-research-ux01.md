---
artifact_id: ux01-ux-research-friction-trace
version: 1.0.0
created_by: uxresearcher
created_at: 2026-09-16
status: final
parent_artifacts: [README.md, apps/web/src/app/page.tsx, apps/web/src/app/chat/page.tsx, apps/web/src/app/reports/page.tsx, apps/web/src/app/signup/page.tsx, apps/web/src/app/hospitals/page.tsx, apps/web/src/components/onboarding/OnboardingModal.tsx, apps/web/src/components/chat/ChatStates.tsx]
related_requirements: [UX-01 friction trace, first-run <10s to value, empty/loading/error/success states on-brand]
approval_status: not-required
---

# UX-01: UX research — friction trace (heuristic + cognitive walkthrough)

Method note: no live users were run in this pass. Below is a code-grounded
cognitive walkthrough (fresh-user, no coaching) across the 5 primary flows,
plus a ready-to-run 5–10 user protocol. Do not present friction counts as
observed user data — they are predicted frictions to validate.

## TTHW (clone → running, fresh machine estimate)

- `scripts/setup.ps1`: venv + pip install (incl. sentence-transformers/torch
  ~2.5GB) + npm install + 2 env files to fill by hand.
- Realistic fresh-machine TTHW: 25–60 min, dominated by torch download,
  npm install, and env gathering (Appwrite IDs/keys, API URL/keys,
  Google Maps key, SMTP/OTP settings). Not one-command.
- Biggest setup frictions: (1) two hand-filled env files with no validation
  until runtime; (2) `hospital_data.csv` and RAG docs required but gitignored
  → silent empty/error states; (3) Tesseract system dep outside pip;
  (4) Appwrite schema/indexes created via separate `node scripts/create-tables.js`
  step that surfaces later as "Database Error: Missing Index" in chat.
- Requirement: setup UX is out of end-user scope, but contributor TTHW
  should get a preflight check script (env validator + data presence).

## Personas (cover all primary goals)

1. P1 — Anxious symptom checker (mobile, English/Hindi mix). Goal: "is this
   urgent, what do I do next." Low health literacy, high stress.
2. P2 — Report uploader (45+, PDF/photo of lab report). Goal: plain-language
   breakdown + what to ask the doctor. Low patience for jargon/progress ambiguity.
3. P3 — Caregiver finding care (urban, phone). Goal: nearby hospital by
   specialty, phone/directions, open-now. Location permission hesitant.
4. P4 — Regional-language first-timer (Hindi/Tamil/Telugu, voice-first).
   Goal: speak instead of typing, get answer in own language.
5. P5 — Returning tracker (dashboard/reports history/outbreaks). Goal: resume
   past chats and reports, spot regional signals.

## Journeys + friction trace (predicted, per persona, no coaching)

J1 — Land → signup → first value (all personas).
Steps: landing (/) → signup (DETAILS → OTP → verify → Appwrite create →
/dashboard) → onboarding modal (name + language) → feature page.
- F1 (P1–P4, high): signup is 2-step OTP + password + verify + account create.
  Failure in step 2 (OTP ok, Appwrite fail) leaves ambiguous account state.
  Error copy is generic ("Failed to send OTP. Please try again").
- F2 (P4, high): onboarding asks name (required, blocks submit if empty) but
  name is never saved (code comment admits display-name update missing) —
  wasted effort, broken promise.
- F3 (all, med): onboarding "Step 1 of 1" progress bar shows two filled bars —
  confusing, looks broken.
- F4 (all, med): onboarding modal is dark-navy only, mismatched with landing
  light theme; ESC/X silently skips and persists — good escape, but no
  "take the tour later" affordance.

J2 — First chat (P1, P4).
Steps: /chat → auto-create session → empty state + suggestions → type/speak →
typing indicator → answer → TTS/translate.
- F5 (P1, high): empty state exists (ChatEmptyState + suggestions) — good. But
  first-run value depends on backend + Appwrite sessions; "Missing Index"
  error exposes console-level copy to end users.
- F6 (P4, high): voice and 9-language support are real differentiators, but
  language selector (chatLanguage default en-IN) is disconnected from
  onboarding language choice — user sets language twice.
- F7 (P1, med): no visible "not a diagnosis / emergency" escalation strip in
  the chat input area audited; disclaimer lives elsewhere. Stressed users
  need it inline.
- F8 (P1, med): stop/abort exists (AbortController) — good; but no retry on
  a failed single message, only dismiss banner.

J3 — Report analysis (P2).
Steps: /reports → file|text toggle → upload → uploading→scanning→analyzing
stages + progress → markdown result → download/history.
- F9 (P2, high): staged progress is honest (5% on start, real awaits) — good.
  But Tesseract/jsPDF are lazy-loaded inside handlers: first-ever analyze on
  slow network stalls at "scanning" with no sub-explanation. Needs "reading
  your photo… this takes ~20s first time" copy.
- F10 (P2, med): storage-backup failure is non-blocking warning — good design.
  But history fetch swallows errors silently ("might just be empty") — user
  cannot distinguish empty vs broken.
- F11 (P2, med): inputType toggle file|text resets nothing visibly; switching
  mid-flow can strand a selected file. Confirm or preserve.

J4 — Find care (P3).
Steps: /hospitals → geolocate/default Delhi center → map + list → filter →
call/directions.
- F12 (P3, high): default center is Delhi (28.61, 77.20). Users outside Delhi
  see wrong-first results before granting location — feels broken. Needs
  explicit city picker before map paint.
- F13 (P3, med): Google Maps JS key required; key missing/invalid → blank map
  pane. Needs branded empty state, not grey box.
- F14 (P3, low): hospital_data.csv gitignored → hospitals API can return
  empty with no explanation. Same empty-vs-broken problem as F10.

J5 — Return + track (P5).
Steps: /dashboard → past chats/reports → /outbreaks signals.
- F15 (P5, med): sessions auto-open most-recent — good. But session titles are
  auto/blank; no rename visible in walkthrough → hard to re-find.
- No major blocker found; dashboard is the strongest loop.

## Magical moments (keep + amplify)

- M1: staged report pipeline with real progress + plain-language breakdown.
- M2: voice input + TTS + 9-language chat (rare in this category).
- M3: non-blocking storage warning (analysis continues) — respectful of intent.
- M4: landing orbital indicator + NumberFlow stats — single bold moment,
  calm otherwise.

## First-run <10s to value: FAIL (as built)

Landing itself is fast (static, no fetch). But first value = signup OTP round
trip + Appwrite create + onboarding + backend-dependent chat. No guest/try
path exists. Recommendation: add read-only demo (sample report analysis +
sample chat transcript) reachable from landing in <10s, no account.

## States audit (empty / loading / error / success)

- Empty: chat has branded ChatEmptyState (pass). Reports/hospitals/history:
  empty vs error indistinguishable (fail — F10/F14). Map-no-key: unbranded (fail).
- Loading: chat skeleton (pass); reports staged steps (pass with F9 caveat);
  landing NumberFlow roll (pass, reduced-motion respected).
- Error: chat inline dismissible banner, 44px dismiss target (pass); signup OTP
  copy generic (fail); "Missing Index" leaks internals (fail).
- Success: CTA hover/focus ring only on landing (thin); report completion has
  no celebration/“what next” (prescribe: next-step CTA → find care / ask chat).

## UX requirements (for design)

- UR-1: Guest demo path: landing → sample value in <10s, no account.
- UR-2: Signup: collapse to single account-creation outcome; specific error
  copy per failure point (OTP send / OTP verify / account create); resend
  timer announced to screen readers.
- UR-3: Onboarding: either save name (call updateName) or drop the field;
  fix "Step 1 of 1"; single language source of truth shared with chat.
- UR-4: Empty states everywhere with one illustration language + primary CTA
  (reports history, hospitals no-result, map-no-key, sessions empty).
- UR-5: Never show raw index/DB errors; map to "Something needs setup /
  try again" with retry button per failed unit (message, upload, history).
- UR-6: Hospitals: city picker before map; explicit location-permission
  explainer; open-now/phone/directions reachable in ≤2 taps.
- UR-7: Chat safety: inline "not a diagnosis — emergency? call…" strip +
  per-message retry.
- UR-8: Reports first-run: "first analysis downloads reader (~20s)" notice;
  preserve file across file|text toggle.
- UR-9: Session rename + search (returning-user loop).
- UR-10: All touch targets ≥44px; focus-visible rings; reduced-motion honored
  beyond landing.

## UX risks

- Medical-safety perception: AI answers without inline escalation read as
  diagnosis. Highest severity.
- Silent-empty confusion (reports history, hospitals) erodes trust in health
  context faster than in other domains.
- OTP+password double friction will dominate drop-off; instrument funnel
  (send → verify → create → onboarding → first chat) before any redesign.
- Regional-language promise vs two-place language setting = broken trust
  for P4; unify.

## 5–10 user protocol (ready to run)

Recruit 2 P1, 2 P2, 2 P3, 2 P4 (+2 spare). No coaching, think-aloud.
Tasks: (1) from landing, get help for a fever; (2) analyze provided sample
CBC photo; (3) find an open hospital near a given area; (4) switch to Hindi
and use voice. Record: time-to-first-value, clicks, stops >5s, confusions,
errors, verbatim. Success bar: ≥7/10 reach value without help; first-run
demo path <10s; zero raw-error exposures.
