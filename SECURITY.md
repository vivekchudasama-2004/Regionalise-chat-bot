# Security Policy

## Reporting a vulnerability
- Email the maintainers privately. Do not open a public issue for vulnerabilities.
- Include: affected version/commit, steps to reproduce with dummy data, impact.

## Guarantees
- No secrets are committed (`.env`/`data/` are gitignored and CI-checked).
- Auth routes are rate-limited; uploads are size-capped and type-checked.
- Production responses never leak stacks, secrets, or PII.

## Scope
- `apps/web` (Next.js) and `apps/api` (FastAPI) in this repo.
