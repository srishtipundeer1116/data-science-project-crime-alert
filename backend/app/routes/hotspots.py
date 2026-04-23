from fastapi import APIRouter, BackgroundTasks
from app.db.mongo import get_db
from app.ml.hotspot_detector import run_dbscan
from app.models.schemas import HotspotOut, RecomputeResponse
from app.config import settings
import logging

router = APIRouter(prefix="/hotspots", tags=["hotspots"])
logger = logging.getLogger(__name__)


@router.get("/", response_model=list[dict])
async def get_hotspots(risk_level: str = None):
    db = get_db()
    query = {}
    if risk_level:
        query["risk_level"] = risk_level.upper()
    hotspots = await db.hotspots.find(query, {"_id": 0}).to_list(None)
    return hotspots


@router.post("/recompute", response_model=RecomputeResponse)
async def recompute_hotspots(background_tasks: BackgroundTasks):
    """
    Triggers DBSCAN recomputation. Runs async in background so endpoint
    returns immediately; a cron job also calls this nightly.
    """
    background_tasks.add_task(_do_recompute)
    return RecomputeResponse(
        recomputed=0,
        message="Recomputation started in background",
    )


@router.post("/recompute/sync", response_model=RecomputeResponse)
async def recompute_hotspots_sync():
    """Blocking recomputation — use for admin/CLI triggers only."""
    count = await _do_recompute()
    return RecomputeResponse(recomputed=count, message=f"Recomputed {count} clusters")


async def _do_recompute() -> int:
    db = get_db()
    crimes = await db.crimes.find(
        {}, {"_id": 0, "location": 1, "crime_type": 1}
    ).to_list(None)

    if not crimes:
        logger.warning("No crimes in DB — skipping DBSCAN")
        return 0

    clusters = run_dbscan(
        crimes,
        eps_km=settings.DBSCAN_EPS_KM,
        min_samples=settings.DBSCAN_MIN_SAMPLES,
    )

    if clusters:
        await db.hotspots.delete_many({})
        await db.hotspots.insert_many(clusters)

    logger.info("Recomputed %d clusters", len(clusters))
    return len(clusters)
