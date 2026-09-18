#!/usr/bin/env bash
# Render.com backend build script.
# Render → Web Service settings:
#   Root Directory:  apps/api
#   Build Command:   bash build.sh   (or ./build.sh)
#   Start Command:   uvicorn health_api.main:app --host 0.0.0.0 --port $PORT --workers 1
set -o errexit

# Always run from this script's folder (apps/api), wherever Render invokes it.
cd "$(dirname "$0")"

echo "==> Using Python $(python --version)"
pip install --upgrade pip
# --no-cache-dir: Render free tier has a small build cache; wheels
# (pandas/numpy/chromadb) otherwise bloat it and slow/age out builds.
pip install --no-cache-dir -r requirements.txt

# Vector store dir (chroma.py resolves it relative to apps/api); created if absent.
mkdir -p chroma_db

echo "==> Build complete."
