# Contributing

## Branches
- `main` is protected. Work on `feature/*` branches, open a PR, get review, merge.

## Commits
- Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:` + scope.

## Before pushing
1. `npm run typecheck` and `npm run lint` in `apps/web` (both green).
2. `pytest tests/unit -q` in `apps/api` (green).
3. `npm run build` in `apps/web` (exit 0).
4. Never commit `.env`, `data/`, or secrets. Check `git status` for leaks.

## Comments
- Explain WHY, not WHAT.
