from fastapi import APIRouter

from health_api.controllers import translate_v2_controller

router = APIRouter(prefix="/api/translate", tags=["Translation"])

router.add_api_route("/", translate_v2_controller.translate_text, methods=["POST"])
