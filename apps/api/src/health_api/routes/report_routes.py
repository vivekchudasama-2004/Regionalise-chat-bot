from fastapi import APIRouter, Depends

from health_api.controllers import reports_controller
from health_api.core.rate_limit import report_rate_limit

router = APIRouter(prefix="/api/reports", tags=["Reports"])

router.add_api_route(
    "/analyze",
    reports_controller.analyze_report,
    methods=["POST"],
    dependencies=[Depends(report_rate_limit)],
)
