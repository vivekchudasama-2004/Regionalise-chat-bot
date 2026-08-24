"""CORS middleware configuration."""
from fastapi.middleware.cors import CORSMiddleware

from health_api.core.config import allowed_origins


def install_cors(app) -> None:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins(),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
