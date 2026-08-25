# One-time setup for local development.
# Usage (PowerShell):  powershell -File scripts/setup.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Write-Host "== Backend ==" -ForegroundColor Cyan
Push-Location "$root/apps/api"
python -m venv .venv
& .venv\Scripts\python -m pip install -r requirements.txt pytest
# Local RAG embeddings (torch stack, ~2.5GB) — not in requirements.txt so
# cloud deploys (Render free tier) skip it; local dev needs it.
& .venv\Scripts\python -m pip install sentence-transformers
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host "  created apps/api/.env — fill in real values!" }
Pop-Location

Write-Host "== Frontend ==" -ForegroundColor Cyan
Push-Location "$root/apps/web"
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local; Write-Host "  created apps/web/.env.local — fill in real values!" }
Pop-Location

Write-Host "Done. Next: fill env files, run scripts/start-dev.ps1" -ForegroundColor Green
