from typing import List, Optional

from fastapi import BackgroundTasks, Query

from health_api.repositories.hospital_repository import hospital_repository
from health_api.repositories.search_log_repository import search_log_repository
from health_api.core.config import appwrite_api_key_present



async def search_hospitals(
    background_tasks: BackgroundTasks,
    query: Optional[str] = Query(None, min_length=1, max_length=200, description="Search by hospital name or speciality"),
    city: Optional[str] = Query(None, min_length=1, max_length=200, description="Filter by city"),
    lat: Optional[float] = Query(None, ge=-90, le=90, description="Latitude for proximity search"),
    lng: Optional[float] = Query(None, ge=-180, le=180, description="Longitude for proximity search"),
    limit: int = Query(10, ge=1, le=50, description="Max results (capped at 50)"),
):
    """Search for hospitals based on query and city."""
    # Log the search in background (fire-and-forget)
    if query or city or (lat and lng):
        if appwrite_api_key_present():
            background_tasks.add_task(
                search_log_repository.create, query, city, lat, lng
            )

    return hospital_repository.search(query=query, city=city, lat=lat, lng=lng, limit=limit)


async def get_cities():
    """Get a list of all unique cities available in the dataset."""
    return hospital_repository.cities()