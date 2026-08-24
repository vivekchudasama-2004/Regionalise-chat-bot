# Health AI Assistant — Web App

Next.js 16 (App Router) frontend for the Health-Assistance platform.

- **Auth:** Appwrite (email OTP signup, session cookie mirror for middleware)
- **Chat:** streaming via Lightning AI; per-message history in Appwrite
- **Reports:** client-side OCR (Tesseract.js) + backend LLM analysis
- **Hospitals:** Google Places nearby search
- **Outbreaks:** Neon Postgres analytics + Leaflet map

## Develop

```powershell
npm install
Copy-Item .env.example .env.local   # fill in real values
npm run dev                          # http://localhost:3000
```

## Gates

```powershell
npm run typecheck
npm run lint
```

The FastAPI backend lives at `../api` (default `http://127.0.0.1:8001/api`).
See the monorepo root `README.md` for full setup.
