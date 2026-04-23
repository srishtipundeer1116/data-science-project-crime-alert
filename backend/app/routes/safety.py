from fastapi import APIRouter, Query
from app.db.mongo import get_db
from app.ml.hotspot_detector import compute_area_risk
from app.models.schemas import RiskResponse, AlertResponse, PushTokenIn
from app.config import settings
import httpx
import logging

router = APIRouter(tags=["safety"])
logger = logging.getLogger(__name__)


@router.get("/risk-score", response_model=RiskResponse)
async def get_risk_score(
    lat: float,
    lon: float,
    radius_km: float = Query(1.0, le=5.0),
):
    db = get_db()
    crimes = await db.crimes.find({
        "location": {
            "$nearSphere": {
                "$geometry": {"type": "Point", "coordinates": [lon, lat]},
                "$maxDistance": radius_km * 1000,
            }
        }
    }).to_list(None)

    risk = compute_area_risk(crimes)
    return RiskResponse(
        risk_score=risk["risk_score"],
        risk_level=risk["risk_level"],
        nearby_crimes=len(crimes),
        dominant_crime=risk["dominant_crime"],
    )


@router.get("/alert-check", response_model=AlertResponse)
async def check_alert(lat: float, lon: float):
    """
    Check if user is inside a HIGH/MEDIUM hotspot cluster.
    Called every 30 s from the mobile app.
    """
    db = get_db()
    hotspot = await db.hotspots.find_one({
        "center": {
            "$nearSphere": {
                "$geometry": {"type": "Point", "coordinates": [lon, lat]},
                "$maxDistance": settings.GEOFENCE_RADIUS_M,
            }
        }
    })

    if hotspot and hotspot.get("risk_level") in ("HIGH", "MEDIUM"):
        emoji = "🔴" if hotspot["risk_level"] == "HIGH" else "🟡"
        return AlertResponse(
            alert=True,
            risk_level=hotspot["risk_level"],
            cluster_id=hotspot.get("cluster_id"),
            message=(
                f"{emoji} {hotspot['risk_level']} risk zone detected. "
                f"Dominant crime: {hotspot.get('dominant_type', 'unknown')}. "
                f"Stay alert."
            ),
        )

    return AlertResponse(alert=False)


@router.post("/push-token")
async def register_push_token(payload: PushTokenIn):
    """Store Expo push token linked to device_id for targeted notifications."""
    db = get_db()
    await db.push_tokens.update_one(
        {"device_id": payload.device_id},
        {"$set": {"expo_push_token": payload.expo_push_token}},
        upsert=True,
    )
    return {"status": "registered"}


@router.post("/send-alert/{cluster_id}")
async def broadcast_alert(cluster_id: int):
    """
    Admin endpoint: push notification to all users near a specific cluster.
    """
    db = get_db()
    hotspot = await db.hotspots.find_one({"cluster_id": cluster_id})
    if not hotspot:
        from fastapi import HTTPException
        raise HTTPException(404, "Cluster not found")

    tokens = [doc["expo_push_token"] async for doc in db.push_tokens.find({})]
    if not tokens:
        return {"sent": 0}

    messages = [
        {
            "to": token,
            "title": f"⚠️ Crime Alert — {hotspot['risk_level']} Risk",
            "body": (
                f"High crime activity detected nearby. "
                f"Dominant: {hotspot.get('dominant_type', 'N/A')}. "
                f"Risk score: {hotspot['risk_score']:.0f}"
            ),
            "sound": "default",
            "data": {"cluster_id": cluster_id, "risk_level": hotspot["risk_level"]},
        }
        for token in tokens
    ]

    async with httpx.AsyncClient() as client:
        resp = await client.post(settings.EXPO_PUSH_URL, json=messages)

    return {"sent": len(messages), "status": resp.status_code}
