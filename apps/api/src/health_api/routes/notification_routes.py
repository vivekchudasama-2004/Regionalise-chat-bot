from fastapi import APIRouter

from health_api.controllers import notifications_controller

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

router.add_api_route("/login", notifications_controller.notify_login, methods=["POST"])
