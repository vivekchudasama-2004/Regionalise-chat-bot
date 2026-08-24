# Hugging Face Space wrapper — builds apps/api's own image in-place.
# The Space repo must contain apps/api/ alongside this file (see README.md).

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr \
        curl \
    && rm -rf /var/lib/apt/lists/*

COPY apps/api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY apps/api/ .

# HF Spaces serves on 7860
ENV PORT=7860
EXPOSE 7860
CMD ["uvicorn", "health_api.main:app", "--host", "0.0.0.0", "--port", "7860"]
