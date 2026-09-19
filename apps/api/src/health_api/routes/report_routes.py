from fastapi import APIRouter, Depends

from health_api.controllers import reports_controller
from health_api.core.rate_limit import report_rate_limit
from health_api.core.security import get_current_user

router = APIRouter(prefix="/api/reports", tags=["Reports"])

router.add_api_route(
    "/analyze",
    reports_controller.analyze_report,
    methods=["POST"],
    # SEC-M1 closed: paid LLM analysis requires a valid user JWT (the web
    # client mints a real Appwrite JWT via getAuthHeaders) + per-user/IP
    # rate limit. Anonymous LLM spend is no longer reachable.
    dependencies=[Depends(get_current_user), Depends(report_rate_limit)],
)
