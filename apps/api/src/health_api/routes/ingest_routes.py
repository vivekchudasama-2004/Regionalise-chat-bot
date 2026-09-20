from fastapi import APIRouter, Depends, BackgroundTasks

from health_api.controllers import ingest_controller
from health_api.core.rate_limit import upload_rate_limit
from health_api.core.security import get_current_user, require_admin

router = APIRouter(prefix="/api/ingest", tags=["Ingestion"], dependencies=[Depends(get_current_user)])

# Uploads are enqueued as background jobs (see ingest_controller.upload_document):
# the response returns immediately with job ids; poll /api/ingest/jobs/{id}.
router.add_api_route(
    "/upload",
    ingest_controller.upload_document,
    methods=["POST"],
    dependencies=[Depends(require_admin), Depends(upload_rate_limit)],
)
# KB filenames + ingest job status leak corpus info — admin-only like
# upload/delete (router already requires any authenticated user).
router.add_api_route(
    "/files",
    ingest_controller.list_files,
    methods=["GET"],
    dependencies=[Depends(require_admin)],
)
router.add_api_route(
    "/files/{filename}",
    ingest_controller.delete_file,
    methods=["DELETE"],
    dependencies=[Depends(require_admin)],
)
router.add_api_route(
    "/jobs/{job_id}",
    ingest_controller.get_job_status,
    methods=["GET"],
    dependencies=[Depends(require_admin)],
)
