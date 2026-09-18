from fastapi import APIRouter, Depends

from health_api.controllers import notifications_controller
from health_api.core.rate_limit import notify_rate_limit

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

router.add_api_route("/login", notifications_controller.notify_login, methods=["POST"], dependencies=[Depends(notify_rate_limit)])
