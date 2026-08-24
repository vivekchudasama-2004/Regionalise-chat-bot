from fastapi import APIRouter

from health_api.controllers import auth_controller

router = APIRouter(prefix="/api/auth", tags=["auth"])

router.add_api_route("/send-otp", auth_controller.send_otp, methods=["POST"])
router.add_api_route("/verify-otp", auth_controller.verify_otp, methods=["POST"])
