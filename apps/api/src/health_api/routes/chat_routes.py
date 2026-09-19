from fastapi import APIRouter, Depends

from health_api.controllers import chat_controller
from health_api.core.rate_limit import chat_rate_limit
from health_api.core.security import get_current_user

# Paid LLM spend: every chat endpoint requires a valid user JWT
# (same as /api/reports/analyze) + per-user/IP rate limit.
router = APIRouter(prefix="/api/chat", tags=["Chat"])

router.add_api_route(
    "/query",
    chat_controller.chat_endpoint,
    methods=["POST"],
    response_model=chat_controller.ChatResponse,
    dependencies=[Depends(get_current_user), Depends(chat_rate_limit)],
)
router.add_api_route(
    "/feedback",
    chat_controller.submit_feedback,
    methods=["POST"],
    dependencies=[Depends(get_current_user)],
)
router.add_api_route(
    "/follow-ups",
    chat_controller.follow_ups_endpoint,
    methods=["POST"],
    dependencies=[Depends(get_current_user), Depends(chat_rate_limit)],
)
