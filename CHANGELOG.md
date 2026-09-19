# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]
### Added
- `apps/web/src/app/{loading,error,not-found}.tsx` per-segment states (project-standards §9).
- Canonical URL + WebSite/Organization JSON-LD in `apps/web/src/app/layout.tsx` (§17).
- `apps/web/vercel.json` IaC for Vercel deploys; `.prettierrc.json`; `test`/`test:e2e` scripts.
- `GET /api/health` alias of `/health` (standard contract path, §10).
- API security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `COOP`, `HSTS`); CORS exposes `X-Request-ID`.
- Upload hardening: 10MB caps on report analyze + STT, STT extension allowlist, PDF magic-byte sniff.
- `UserCreateRequest` now uses `EmailStr` + password/name length bounds.
- Docker: non-root `appuser` + `HEALTHCHECK` in `apps/api/Dockerfile`; compose `healthcheck`/`restart`/`user`/resource limits + `service_healthy` ordering.
- CI: web `build` + `npm audit` jobs; backend unit-test job.
- Docs: `CHANGELOG.md`, `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`.
