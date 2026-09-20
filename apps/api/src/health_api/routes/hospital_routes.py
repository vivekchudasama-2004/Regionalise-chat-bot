from fastapi import APIRouter, Depends

from health_api.controllers import hospitals_controller
from health_api.core.rate_limit import hospitals_rate_limit

# Public search by design (no JWT): hospital directory is non-sensitive.
# Search-log writes stay anonymous (no user binding) for the same reason.

router = APIRouter(
    prefix="/api/hospitals",
    tags=["Hospitals"],
    dependencies=[Depends(hospitals_rate_limit)],
)

router.add_api_route("", hospitals_controller.search_hospitals, methods=["GET"], response_model=list[dict])
router.add_api_route("/cities", hospitals_controller.get_cities, methods=["GET"], response_model=list[str])
