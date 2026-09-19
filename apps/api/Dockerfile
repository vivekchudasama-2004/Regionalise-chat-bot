# The ONLY Dockerfile for the API service.
# Build from apps/api:  docker build -t health-api .
#
# Sized for Render's FREE plan (512MB RAM):
#   - no torch/sentence-transformers in the image (EMBEDDING_PROVIDER=nim
#     runs embeddings on NVIDIA NIM instead of in-process)
#   - 1 worker, binds $PORT (Render injects it; defaults to 8001 locally)
#
# Multi-stage: `builder` compiles/installs wheels, `runtime` ships only the
# installed packages + app source (no pip cache, no build tools).

# ---- builder ---------------------------------------------------------------
FROM python:3.11.9-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
# No torch/sentence-transformers here by design (see requirements.txt:3-6).
# --no-cache-dir keeps the layer lean for Render's small build cache.
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir --prefix=/install -r requirements.txt

# ---- runtime ---------------------------------------------------------------
FROM python:3.11.9-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src

WORKDIR /app

# System deps: tesseract for OCR; curl for the container HEALTHCHECK probe.
# (ffmpeg ships via imageio-ffmpeg on pip — no apt package needed.)
RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr \
        curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /install /usr/local
COPY . .

# WHY launch-checklist §18: run as non-root + platform health probe.
RUN useradd --create-home --uid 10001 appuser \
    && mkdir -p /app/static/audio /app/chroma_db /app/data \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-8001}/health" || exit 1
# Shell form so $PORT expands at runtime. 1 worker: the free instance cannot
# fit two full app processes (per-worker caches are an accepted tradeoff).
CMD ["sh", "-c", "uvicorn health_api.main:app --host 0.0.0.0 --port ${PORT:-8001} --workers 1"]
