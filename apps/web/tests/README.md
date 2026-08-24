# Frontend tests

Placeholder for the frontend test suite (not yet wired — requires installing a
test runner, e.g. `vitest` + `@testing-library/react`, or Playwright for E2E).

Suggested first targets once installed:

- `src/lib/request-cache.ts` — dedup + TTL behavior (pure logic, no DOM)
- `src/lib/server-auth.ts` — JWT header parsing / unauthenticated rejection
- `src/components/MessageRenderer.tsx` — chart-block splitting vs markdown text

Until then, correctness is guarded by CI's `typecheck` + `lint` jobs.
