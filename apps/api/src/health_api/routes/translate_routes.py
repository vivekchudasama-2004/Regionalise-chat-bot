from fastapi import APIRouter, Depends

from health_api.controllers import translate_v2_controller
from health_api.core.rate_limit import translate_rate_limit
from health_api.core.security import get_current_user

# Translation costs network/LLM spend: require a valid user JWT + rate limit.
router = APIRouter(
    prefix="/api/translate",
    tags=["Translation"],
    dependencies=[Depends(get_current_user), Depends(translate_rate_limit)],
)

router.add_api_route("/", translate_v2_controller.translate_text, methods=["POST"])
