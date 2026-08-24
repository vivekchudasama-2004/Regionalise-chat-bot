from fastapi import APIRouter

from health_api.controllers import reports_controller

router = APIRouter(prefix="/api/reports", tags=["Reports"])

router.add_api_route("/analyze", reports_controller.analyze_report, methods=["POST"])
