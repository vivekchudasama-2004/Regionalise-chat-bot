from fastapi import APIRouter, Depends

from health_api.controllers import speech_controller
from health_api.core.rate_limit import speech_rate_limit

router = APIRouter(prefix="/api/speech", tags=["Speech"], dependencies=[Depends(speech_rate_limit)])

router.add_api_route("/stt", speech_controller.speech_to_text, methods=["POST"])
router.add_api_route("/tts", speech_controller.text_to_speech, methods=["POST"])
router.add_api_route("/tts/chunks", speech_controller.text_to_speech_chunks, methods=["POST"])
