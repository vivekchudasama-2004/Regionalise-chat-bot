"""Chat boundary schemas (single home for request/response models).

Controller-local Pydantic models predate the central registry — all chat
models now live here; controllers import them (never re-declare).
"""
import re

from pydantic import BaseModel, Field, field_validator

CHAT_MAX_CHARS = 1000
HISTORY_MAX_MESSAGES = 20
HISTORY_MAX_CONTENT = 2000


class ChatRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=CHAT_MAX_CHARS)
    mode: str = "rag"
    history: list[dict] = Field(default_factory=list, max_length=HISTORY_MAX_MESSAGES)
    language: str = "en-in"
    stream: bool = True

    @field_validator("text")
    @classmethod
    def _strip_control_chars(cls, v: str) -> str:
        cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", v).strip()
        if not cleaned:
            raise ValueError("Message must contain visible characters")
        return cleaned

    @field_validator("history")
    @classmethod
    def _cap_history(cls, v: list[dict]) -> list[dict]:
        capped = []
        for msg in v[-HISTORY_MAX_MESSAGES:]:
            if not isinstance(msg, dict):
                continue
            capped.append({
                "role": str(msg.get("role", ""))[:16],
                "content": str(msg.get("content", ""))[:HISTORY_MAX_CONTENT],
            })
        return capped

    @field_validator("language")
    @classmethod
    def _norm_language(cls, v: str) -> str:
        return (v or "en-in").strip().lower()[:10]


class ChatResponse(BaseModel):
    message: str
    chart_data: dict | None = None
    sources: list[dict] = []


class FeedbackRequest(BaseModel):
    question: str = Field(..., max_length=2000)
    answer: str = Field(..., max_length=8000)
    rating: int
    sources: list[dict] = Field(default_factory=list, max_length=20)
    language: str = "en-in"


class FollowUpsRequest(BaseModel):
    question: str = Field(..., max_length=500)
    answer: str = Field(..., max_length=4000)
