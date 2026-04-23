from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from datetime import datetime


class GeoPoint(BaseModel):
    type: str = "Point"
    coordinates: List[float]  # [longitude, latitude]


class CrimeIn(BaseModel):
    district: str
    crime_type: Literal[
        "theft", "robbery", "murder", "rape",
        "gangrape", "sexual_harassement", "assualt_murders"
    ]
    location: GeoPoint
    date: Optional[datetime] = None
    beat: Optional[str] = None


class CrimeOut(CrimeIn):
    id: Optional[str] = Field(None, alias="_id")
    severity_weight: int = 1
    risk_score: float = 0.0

    class Config:
        populate_by_name = True


class HotspotOut(BaseModel):
    cluster_id: int
    center: GeoPoint
    crime_count: int
    risk_score: float
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]
    dominant_type: Optional[str] = None
    radius_km: Optional[float] = None


class RiskResponse(BaseModel):
    risk_score: float
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]
    nearby_crimes: int
    dominant_crime: Optional[str] = None


class AlertResponse(BaseModel):
    alert: bool
    risk_level: Optional[str] = None
    message: Optional[str] = None
    cluster_id: Optional[int] = None


class PushTokenIn(BaseModel):
    expo_push_token: str
    device_id: str


class RecomputeResponse(BaseModel):
    recomputed: int
    message: str
