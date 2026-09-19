"""Central schema registry (project-standards: one schema home per boundary).

WHY central: routes validate at the boundary with exactly these models, and
tests import the same models — one definition enforced everywhere, never
re-declared per controller. Controller-local request models predate this
registry; new endpoints must add their models here.
"""
from health_api.schemas.admin import RoleUpdateRequest, UserCreateRequest
from health_api.schemas.auth import SendOTPRequest, VerifyOTPRequest
from health_api.schemas.chat import ChatRequest, ChatResponse, FeedbackRequest, FollowUpsRequest

__all__ = [
    "ChatRequest",
    "ChatResponse",
    "FeedbackRequest",
    "FollowUpsRequest",
    "RoleUpdateRequest",
    "SendOTPRequest",
    "UserCreateRequest",
    "VerifyOTPRequest",
]
