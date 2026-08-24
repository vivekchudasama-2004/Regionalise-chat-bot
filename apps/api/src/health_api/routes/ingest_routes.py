from fastapi import APIRouter, Depends

from health_api.controllers import ingest_controller
from health_api.core.security import get_current_user, require_admin

router = APIRouter(prefix="/api/ingest", tags=["Ingestion"], dependencies=[Depends(get_current_user)])

router.add_api_route(
    "/upload",
    ingest_controller.upload_document,
    methods=["POST"],
    dependencies=[Depends(require_admin)],
)
router.add_api_route("/files", ingest_controller.list_files, methods=["GET"])
router.add_api_route(
    "/files/{filename}",
    ingest_controller.delete_file,
    methods=["DELETE"],
    dependencies=[Depends(require_admin)],
)
