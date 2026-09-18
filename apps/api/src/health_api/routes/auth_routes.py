from fastapi import APIRouter, Depends

from health_api.controllers import auth_controller
from health_api.core.rate_limit import auth_rate_limit

router = APIRouter(prefix="/api/auth", tags=["auth"])

router.add_api_route("/send-otp", auth_controller.send_otp, methods=["POST"], dependencies=[Depends(auth_rate_limit)])
router.add_api_route("/verify-otp", auth_controller.verify_otp, methods=["POST"], dependencies=[Depends(auth_rate_limit)])
