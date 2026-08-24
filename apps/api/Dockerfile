# The ONLY Dockerfile for the API service.
# Build from apps/api:  docker build -t health-api .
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
CMD ["uvicorn", "health_api.main:app", "--host", "0.0.0.0", "--port", "8001"]
