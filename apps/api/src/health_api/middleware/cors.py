"""CORS middleware configuration."""
from fastapi.middleware.cors import CORSMiddleware

from health_api.core.config import allowed_origins


def install_cors(app) -> None:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins(),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )


def install_security_headers(app) -> None:
    """WHY project-standards §8/§14 + launch-checklist §33: defense-in-depth
    headers on the API (Next.js already sets them on web via next.config.ts).
    TrustedHost is intentionally NOT enforced here: Render/Vercel front
    domains vary per env and a wrong allowlist would 400 prod health checks."""

    @app.middleware("http")
    async def _security_headers(request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        # HSTS is terminated at the platform edge (Render/Vercel force HTTPS);
        # emit it anyway for direct-origin hits.
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload"
        )
        return response
