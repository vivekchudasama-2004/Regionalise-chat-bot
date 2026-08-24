from fastapi import APIRouter

from health_api.controllers import speech_controller

router = APIRouter(prefix="/api/speech", tags=["Speech"])

router.add_api_route("/stt", speech_controller.speech_to_text, methods=["POST"])
router.add_api_route("/tts", speech_controller.text_to_speech, methods=["POST"])
