# Stop any running node processes to prevent conflicts
Write-Host "Cleaning up old Node.js processes..." -ForegroundColor Yellow
Stop-Process -Name "node" -ErrorAction SilentlyContinue -Force

# Remove the Next.js lock file if it exists
$lockFile = ".next\dev\lock"
if (Test-Path $lockFile) {
    Write-Host "Removing stale lock file..." -ForegroundColor Yellow
    Remove-Item $lockFile -Force
}

# Start the dev server
Write-Host "Starting Next.js Dev Server..." -ForegroundColor Green
npm run dev
