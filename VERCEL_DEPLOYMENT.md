# Deploying Health Assistance to Vercel

This repository contains both the Frontend (Next.js) and Backend (FastAPI). To deploy them to Vercel, you will create two separate projects linked to the same repository.

## 1. Deploying the Frontend (health-chatbot-app)

1.  Log in to your [Vercel Dashboard](https://vercel.com/dashboard).
2.  Click **"Add New..."** -> **"Project"**.
3.  Import your GitHub repository `Health-Assistance` (or whatever it is named).
4.  **Configure Project**:
    *   **Project Name**: `health-assistance-frontend` (or your choice).
    *   **Framework Preset**: Next.js (should be auto-detected).
    *   **Root Directory**: Click "Edit" and select `health-chatbot-app`.
5.  **Environment Variables**:
    *   Add `NEXT_PUBLIC_API_URL`.
    *   Value: The URL of your deployed backend (e.g., `https://health-assistance-backend.vercel.app`). *You can update this later after deploying the backend.*
6.  Click **Deploy**.

## 2. Deploying the Backend (backend_fastapi)

> **⚠️ WARNING**: Vercel Serverless Functions have a maximum size limit only 250MB (unzipped). Your backend includes heavy libraries like `torch` and `transformers`.
> 
> **It is highly likely that the backend build will fail on Vercel** due to size limits.
> 
> **Recommended Alternative**: Deploy the backend to **Render**, **Railway**, or **Fly.io** using the `Dockerfile` or Python environment support. These platforms support larger applications.

If you still want to try Vercel:

1.  Log in to your **Vercel Dashboard**.
2.  Click **"Add New..."** -> **"Project"**.
3.  Import the **same** GitHub repository.
4.  **Configure Project**:
    *   **Project Name**: `health-assistance-backend`.
    *   **Framework Preset**: Other (or Python? Vercel usually detects `vercel.json`).
    *   **Root Directory**: Click "Edit" and select `backend_fastapi`.
5.  **Environment Variables**:
    *   Add any secrets required by your backend (e.g., `OPENAI_API_KEY`, `GOOGLE_API_KEY`, DB credentials, etc.).
6.  Click **Deploy**.

## 3. Connecting Them
Once the backend is deployed (if successful), copy its URL (e.g., `https://health-assistance-backend.vercel.app`) and update the **Frontend** project's `NEXT_PUBLIC_API_URL` environment variable. Redeploy the frontend.
