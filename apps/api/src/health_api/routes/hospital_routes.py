from fastapi import APIRouter, Depends

from health_api.controllers import hospitals_controller
from health_api.core.rate_limit import hospitals_rate_limit
from health_api.core.security import get_current_user  # noqa: F401

router = APIRouter(
    prefix="/api/hospitals",
    tags=["Hospitals"],
    dependencies=[Depends(hospitals_rate_limit)],
)

router.add_api_route("", hospitals_controller.search_hospitals, methods=["GET"], response_model=list[dict])
router.add_api_route("/cities", hospitals_controller.get_cities, methods=["GET"], response_model=list[str])
