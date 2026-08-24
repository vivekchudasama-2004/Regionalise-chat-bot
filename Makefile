# Health-Assistance monorepo commands (Windows: use scripts/*.ps1 or Git Bash make)

.PHONY: install dev api web test test-api lint typecheck clean

install:
	cd apps/api && python -m venv .venv && .venv/Scripts/python -m pip install -r requirements.txt pytest
	cd apps/web && npm install

api:
	cd apps/api && PYTHONPATH=src uvicorn health_api.main:app --port 8001 --reload

web:
	cd apps/web && npm run dev

dev:
	powershell -File scripts/start-dev.ps1

test-api:
	cd apps/api && pytest tests -q

lint:
	cd apps/web && npm run lint

typecheck:
	cd apps/web && npm run typecheck

clean:
	find . -name __pycache__ -type d -prune -exec rm -rf {} \; 2>/dev/null || true
	rm -rf apps/web/.next
