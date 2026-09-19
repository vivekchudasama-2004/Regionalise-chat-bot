from fastapi import APIRouter, Depends

from health_api.controllers import auth_controller
from health_api.core.rate_limit import auth_rate_limit
from health_api.core.security import get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])

router.add_api_route("/send-otp", auth_controller.send_otp, methods=["POST"], dependencies=[Depends(auth_rate_limit)])
router.add_api_route("/verify-otp", auth_controller.verify_otp, methods=["POST"], dependencies=[Depends(auth_rate_limit)])

# Self-service data rights (COMP-H3): export + erasure for the caller's own
# data. Authenticated + rate-limited like the OTP endpoints.
router.add_api_route(
    "/account/export", auth_controller.export_my_data, methods=["GET"],
    dependencies=[Depends(get_current_user), Depends(auth_rate_limit)],
)
router.add_api_route(
    "/account", auth_controller.delete_my_data, methods=["DELETE"],
    dependencies=[Depends(get_current_user), Depends(auth_rate_limit)],
)
