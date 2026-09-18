# COMP-01 Compliance Report — Privacy, PII/Health, Legal

artifact_id: COMP-01-compliance-report
version: 1.0.0
created_by: complianceagent
created_at: 2026-09-16
status: final
parent_artifacts: []
related_requirements: [launch-4, launch-23]
approval_status: pending-human-review

## 1. Scope
Health Assistance app: Next.js web + FastAPI backend + Appwrite Cloud (auth + database + storage). India-first (hi-IN/bn-IN/ta-IN/te-IN/mr-IN/gu-IN/kn-IN/ml-IN/en-US locales). No US PHI handling; not a HIPAA covered entity. DPDP Act 2023 (India) applies; GDPR applies if EU users served.

## 2. Data inventory (what / why / retention / who / encryption / delete / export)

| Data | What | Why | Retention (observed) | Who can access | Encryption | Delete | Export |
|---|---|---|---|---|---|---|---|
| Identity (Appwrite Auth) | name, email, prefs.role | login, admin gating | indefinite; no TTL found | user + backend API key; JWT-verified routes (core/security.py) | TLS in transit; at-rest per Appwrite Cloud | no self-delete endpoint found | none found |
| OTP (otp_verifications) | email, otp HASH (sha256 email:code), expiresAt, isUsed | email login | 10-min expiry enforced (auth_controller.py OTP_EXPIRY_MINUTES=10); stale-doc purge not found | backend API key only (LOCKED_COLLECTIONS in tighten_existing_permissions.py) | hash-only storage, never plaintext | no purge job found | N/A |
| AI chats (ai_chats + chat_messages) | userId, title, messages JSON (legacy), per-message sessionId/userId/role/content/timestamp | chat history, sidebar preview | indefinite; no TTL | owner-only per-doc perms + document_security (create_chat_message_collections.py; tighten script) | TLS; no field-level encryption | delete_session, delete_all_for_user, delete_messages_by_user (chat_repository.py) | none found |
| Regional chats (regional_chats_ + regional_chat_messages) | same + lastMessagePreview | same, regional languages | indefinite; no TTL | same owner-only model | same | same | none found |
| Reports (reports) | userId, fileUrl, analysis, type/title/timestamp/status | medical report analysis | indefinite; no TTL; backing file lifecycle (storage bucket) unclear | owner-only per-doc (OWNER_COLLECTIONS) | TLS; analysis text in clear | delete_by_user (report_repository.py); file-object delete unconfirmed | none found |
| Search logs (search_logs) | query, city, lat/lng, timestamp, user_id | hospital search analytics | indefinite; no TTL | backend API key only | TLS | no delete path found | N/A |
| Voice in (STT) | uploaded audio | transcription | transient tempfile (mkstemp stt_, deleted in finally — speech_controller.py) GOOD | request-scoped | TLS; forwarded to recognizer (see 5) | auto-deleted | N/A |
| Voice out (TTS) | answer text -> mp3 | audio playback | static/audio/tts_<hex>.mp3 retention/cleanup unclear; chunks cap 20, 4000 chars | any holder of URL (no auth check seen on /static/audio) | TLS | no cleanup job found | N/A |
| Images/PDFs (reports) | uploaded report files | OCR + LLM analysis | in-memory/file read per request; persisted only via fileUrl if stored — unconfirmed | uploader + backend | TLS | unconfirmed for stored objects | none found |

PII minimization observed: OTP plaintext never stored (hash only); JWT cache keys are sha256 (security.py); STT tempfiles randomized + deleted. Health content is user-volunteered chat/report text — no separate PHI store.

## 3. Access control / data flow
- Auth: Appwrite JWT Bearer, fail-closed, negative results never cached (core/security.py). GOOD.
- Appwrite isolation: new message collections created with permissions=[] + document_security=True (secure by default). Legacy ai_chats/regional_chats_/reports retroactively locked by tighten_existing_permissions.py (per-doc owner read/update/delete, collection perms emptied). search_logs + otp_verifications fully locked to backend key. Storage bucket guest ("any") read removed. GOOD — verify tighten script has been RUN in prod (evidence: script exists; runtime state not verified here).
- Migration (migrate_chats_to_messages.py): per-message docs written with owner-only perms; legacy messages JSON left in place (rollback-safe) — NOTE: legacy JSON duplicates content; both copies inherit session-doc perms.
- Admin: require_admin via prefs.role (security.py); admin analytics use capped scans (count_grouped_by_user cap 1000).

## 4. Health disclaimer (not HIPAA)
- PRESENT in backend: MEDICAL_DISCLAIMER appended to symptom/treatment answers, needs_medical_disclaimer keyword gate, dosage-refusal patterns, emergency-care redirect, no-personal-prescription rule (services/rag/query_flow.py). Unit-tested (tests/unit/test_security_hardening.py). GOOD.
- PRESENT in frontend: regional.disclaimer "AI can make mistakes..." in 9 locales. GOOD.
- Position: general health information, not medical advice; no diagnosis/treatment claims; no HIPAA BAA; Appwrite Cloud + NVIDIA NIM process user health text as processors — must be disclosed, not framed as HIPAA-compliant.

## 5. External processors (disclosure duties)
- NVIDIA NIM (LLM answers + report analysis + optional embeddings): user health text leaves the boundary. Needs DPA + disclosure + consent.
- STT recognizer via SpeechRecognition (provider unconfirmed — commonly Google Speech API): voice audio leaves boundary. Confirm provider; disclose.
- deep-translator (translation): text leaves boundary. Disclose.
- gTTS (Google TTS): answer text leaves boundary. Disclose (unofficial endpoint; ToS risk).
- Appwrite Cloud (nyc region endpoint in .env.example): all data at rest/in transit there. Needs DPA; data-residency note for DPDP.
- Tesseract OCR / pypdf / Pillow: local, no transfer. GOOD.

## 6. Licenses / dataset
- Code deps (requirements.txt): FastAPI/uvicorn/pydantic (MIT/BSD-class), langchain* (MIT), chromadb (Apache-2.0), openai client (MIT), appwrite (BSD-3), gTTS (MIT but wraps unofficial Google endpoint), SpeechRecognition (BSD), deep-translator (MIT, hits free third-party endpoints), pypdf (BSD), pytesseract/Pillow, pandas/tabulate. No LICENSE file for this repo found — ADD one.
- Models: meta/llama-3.3-70b-instruct + llama-3.1-8b-instruct via NIM (Meta Llama Community License + NVIDIA API ToS); nv-embedqa-e5-v5 optional. Comply with Llama use policy; no model redistribution observed.
- Data: hospital_data.csv provenance/license undocumented; contains third-party contact details (emails/phones/websites) — verify source license + DPDP lawful basis before public launch.

## 7. Findings (severity + evidence)
- HIGH-1 No Privacy Policy / ToS / consent: no policy pages or consent flow found in apps/web/src (only AI-mistake disclaimer strings). Blocks DPDP/GDPR launch duties (notice, consent, grievance redressal). BLOCKS release.
- HIGH-2 No retention schedule / purge: chats, reports, search_logs indefinite; OTP stale docs, TTS mp3s, search logs have no TTL/cleanup. Violates storage-limitation/minimization. BLOCKS release (needs policy + jobs or accepted exception).
- HIGH-3 No DSR delete/export self-service: repo-level delete_by_user exists but no user-facing delete-account/export endpoint found. DPDP/GDPR access/erasure rights unmet. BLOCKS release.
- MEDIUM-1 External AI/STT/TTS/translate transfers undisclosed: health text/voice sent to NVIDIA/Google-class endpoints with no DPA evidence or user notice. Add DPAs + disclosure + consent.
- MEDIUM-2 Report file-object lifecycle unconfirmed: report_repository deletes docs; storage fileUrl object deletion + bucket per-object perms not verified. Confirm or fix orphaned files.
- MEDIUM-3 TTS mp3s under /static/audio appear URL-addressable without auth check: confirm auth/expiry or scope to owner.
- MEDIUM-4 Legacy chat messages JSON retained post-migration: dual copies of health text; decide retention then purge legacy field.
- LOW-1 No repo LICENSE; hospital_data.csv provenance undocumented. Add both.
- LOW-2 No field-level encryption for chat/analysis content (TLS + Appwrite at-rest only). Acceptable if risk-accepted; document.

## 8. Privacy control list (required before launch)
1. Publish Privacy Policy + ToS (data inventory table above, processors in 5, retention, rights, grievance officer for DPDP, contact). [HIGH-1]
2. Adopt retention schedule (e.g., chats/reports 12–24 mo or user-deleted; search_logs 90 d anonymized; OTP docs 24 h purge; TTS mp3s 24 h purge) + implement purge jobs. [HIGH-2]
3. Ship user-facing Delete-account (calls delete_all_for_user + delete_by_user + storage objects + Auth user) and Export-data endpoints. [HIGH-3]
4. Sign DPAs (Appwrite, NVIDIA/NIM host, STT/TTS/translate providers); add processor disclosure + consent checkbox at signup/report-upload/voice use. [MEDIUM-1]
5. Verify tighten_existing_permissions.py applied in prod; audit storage bucket per-object perms; confirm report file delete path. [MEDIUM-2]
6. Auth-protect or expire /static/audio URLs. [MEDIUM-3]
7. Purge legacy messages JSON after migration verified. [MEDIUM-4]
8. Add repo LICENSE; document hospital_data.csv source/license. [LOW-1]

## 9. Verdict
FAIL — release blocked on HIGH-1/2/3 until policy + retention + DSR path exist or a human accepts them as exceptions per CONTRACT §9. No out-of-scope work performed. No secrets touched.
