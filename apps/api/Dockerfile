# The ONLY Dockerfile for the API service.
# Build from apps/api:  docker build -t health-api .
#
# Sized for Render's FREE plan (512MB RAM):
#   - no torch/sentence-transformers in the image (EMBEDDING_PROVIDER=nim
#     runs embeddings on NVIDIA NIM instead of in-process)
#   - 1 worker, binds $PORT (Render injects it; defaults to 8001 locally)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src

WORKDIR /app

# System deps: ffmpeg ships via imageio-ffmpeg (pip); tesseract for OCR.
RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr \
        curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8001
# Shell form so $PORT expands at runtime. 1 worker: the free instance cannot
# fit two full app processes (per-worker caches are an accepted tradeoff).
CMD ["sh", "-c", "uvicorn health_api.main:app --host 0.0.0.0 --port ${PORT:-8001} --workers 1"]
