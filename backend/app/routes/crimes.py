from fastapi import APIRouter, Query, HTTPException
from app.db.mongo import get_db
from app.models.schemas import CrimeIn, CrimeOut
from bson import ObjectId
from typing import Optional

router = APIRouter(prefix="/crimes", tags=["crimes"])


def _serialize(doc: dict) -> dict:
    doc["_id"] = str(doc["_id"])
    return doc


@router.get("/", response_model=list[dict])
async def list_crimes(
    district: Optional[str] = None,
    crime_type: Optional[str] = None,
    limit: int = Query(100, le=500),
    skip: int = 0,
):
    db = get_db()
    query: dict = {}
    if district:
        query["district"] = {"$regex": district, "$options": "i"}
    if crime_type:
        query["crime_type"] = crime_type

    cursor = db.crimes.find(query).skip(skip).limit(limit)
    return [_serialize(doc) async for doc in cursor]


@router.get("/stats")
async def crime_stats():
    db = get_db()
    pipeline = [
        {"$group": {"_id": "$crime_type", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
    ]
    result = await db.crimes.aggregate(pipeline).to_list(None)
    total = await db.crimes.count_documents({})
    districts = await db.crimes.distinct("district")
    return {
        "total": total,
        "by_type": [{"crime_type": r["_id"], "count": r["count"]} for r in result],
        "districts_count": len(districts),
    }


@router.get("/nearby")
async def nearby_crimes(
    lat: float,
    lon: float,
    radius_km: float = Query(1.0, le=10.0),
):
    db = get_db()
    crimes = await db.crimes.find({
        "location": {
            "$nearSphere": {
                "$geometry": {"type": "Point", "coordinates": [lon, lat]},
                "$maxDistance": radius_km * 1000,
            }
        }
    }).limit(200).to_list(None)
    return [_serialize(c) for c in crimes]


@router.post("/", status_code=201)
async def create_crime(crime: CrimeIn):
    from app.ml.hotspot_detector import SEVERITY_WEIGHTS
    db = get_db()
    doc = crime.model_dump()
    doc["severity_weight"] = SEVERITY_WEIGHTS.get(crime.crime_type, 1)
    result = await db.crimes.insert_one(doc)
    return {"id": str(result.inserted_id)}
