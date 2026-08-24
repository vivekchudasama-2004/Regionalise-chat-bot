# Start both apps for local development.
# Usage (PowerShell):  powershell -File scripts/start-dev.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

# Backend (FastAPI, port 8001)
Start-Process powershell -ArgumentList "-NoExit", "-Command", @"
Set-Location '$root/apps/api'
`$env:PYTHONPATH = 'src'
& .venv\Scripts\python -m uvicorn health_api.main:app --host 127.0.0.1 --port 8001 --reload
"@

# Frontend (Next.js, port 3000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", @"
Set-Location '$root/apps/web'
npm run dev
"@

Write-Host "API:  http://127.0.0.1:8001/docs" -ForegroundColor Green
Write-Host "Web:  http://localhost:3000" -ForegroundColor Green
