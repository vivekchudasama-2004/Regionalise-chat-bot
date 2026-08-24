from fastapi import APIRouter

from health_api.controllers import chat_controller

router = APIRouter(prefix="/api/chat", tags=["Chat"])

router.add_api_route(
    "/query",
    chat_controller.chat_endpoint,
    methods=["POST"],
    response_model=chat_controller.ChatResponse,
)
