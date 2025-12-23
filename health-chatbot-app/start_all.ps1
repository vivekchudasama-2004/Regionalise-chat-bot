# Start the Flask AI Service (Lightning Deploy)
Write-Host "Starting AI Service (Flask)..." -ForegroundColor Cyan
Start-Process -FilePath "python" -ArgumentList "lightning_deploy.py" -WorkingDirectory "$PSScriptRoot" -WindowStyle Minimized

# Start the FastAPI Backend (Regional Chat & RAG)
Write-Host "Starting Backend Service (FastAPI)..." -ForegroundColor Cyan
Start-Process -FilePath "uvicorn" -ArgumentList "main:app --reload --port 8000" -WorkingDirectory "$PSScriptRoot\backend_fastapi" -WindowStyle Minimized

# Start the Next.js Frontend
Write-Host "Starting Frontend (Next.js)..." -ForegroundColor Green
npm run dev
