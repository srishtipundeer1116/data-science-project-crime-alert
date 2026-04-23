"""
DBSCAN-based geo-spatial crime hotspot detection.

Uses Haversine metric so eps is in real-world km regardless of lat/lng.
Severity weights follow IPC classification seriousness levels.
"""
import numpy as np
from sklearn.cluster import DBSCAN
from collections import Counter
import logging

logger = logging.getLogger(__name__)

# IPC-based severity weights (higher = more serious)
SEVERITY_WEIGHTS: dict[str, int] = {
    "theft": 1,
    "robbery": 3,
    "sexual_harassement": 5,
    "assualt_murders": 7,
    "rape": 8,
    "murder": 10,
    "gangrape": 10,
}

EARTH_RADIUS_KM = 6371.0


def run_dbscan(crimes: list[dict], eps_km: float = 0.5, min_samples: int = 5) -> list[dict]:
    """
    Run DBSCAN on crime records and return hotspot cluster metadata.

    Args:
        crimes: List of crime dicts with 'location.coordinates' [lon, lat]
        eps_km: Neighbourhood radius in kilometres
        min_samples: Minimum points to form a dense region

    Returns:
        List of hotspot dicts ready for MongoDB insertion
    """
    if len(crimes) < min_samples:
        logger.warning("Not enough crimes (%d) to form clusters (min=%d)", len(crimes), min_samples)
        return []

    # Extract [lat, lon] pairs (sklearn haversine expects lat first)
    coords = np.array([
        [c["location"]["coordinates"][1], c["location"]["coordinates"][0]]
        for c in crimes
    ])

    coords_rad = np.radians(coords)
    eps_rad = eps_km / EARTH_RADIUS_KM

    db = DBSCAN(
        eps=eps_rad,
        min_samples=min_samples,
        algorithm="ball_tree",
        metric="haversine",
        n_jobs=-1,
    )
    labels = db.fit_predict(coords_rad)

    unique_labels = set(labels)
    unique_labels.discard(-1)  # -1 = noise, skip

    clusters: list[dict] = []
    for cluster_id in unique_labels:
        mask = labels == cluster_id
        cluster_crimes = [c for c, m in zip(crimes, mask) if m]
        cluster_coords = coords[mask]

        lat_center = float(cluster_coords[:, 0].mean())
        lon_center = float(cluster_coords[:, 1].mean())

        # Weighted risk score: sum of (frequency × severity)
        crime_types = [c.get("crime_type", "theft") for c in cluster_crimes]
        risk_score = float(sum(SEVERITY_WEIGHTS.get(ct, 1) for ct in crime_types))

        # Approximate cluster radius (max distance from centroid)
        centroid_rad = np.radians([[lat_center, lon_center]])
        from sklearn.metrics.pairwise import haversine_distances
        dists_rad = haversine_distances(coords_rad[mask], centroid_rad)
        radius_km = float(dists_rad.max() * EARTH_RADIUS_KM)

        dominant_type = Counter(crime_types).most_common(1)[0][0]

        risk_level = "HIGH" if risk_score > 50 else "MEDIUM" if risk_score > 20 else "LOW"

        clusters.append({
            "cluster_id": int(cluster_id),
            "center": {
                "type": "Point",
                "coordinates": [lon_center, lat_center],
            },
            "crime_count": int(mask.sum()),
            "risk_score": risk_score,
            "risk_level": risk_level,
            "dominant_type": dominant_type,
            "radius_km": round(radius_km, 3),
        })

    logger.info(
        "DBSCAN: %d crimes → %d clusters (%d noise points)",
        len(crimes),
        len(clusters),
        (labels == -1).sum(),
    )
    return clusters


def compute_area_risk(nearby_crimes: list[dict]) -> dict:
    """Compute risk score and level for an arbitrary lat/lon from nearby crimes."""
    if not nearby_crimes:
        return {"risk_score": 0.0, "risk_level": "LOW", "dominant_crime": None}

    score = sum(SEVERITY_WEIGHTS.get(c.get("crime_type", "theft"), 1) for c in nearby_crimes)
    types = [c.get("crime_type", "theft") for c in nearby_crimes]
    dominant = Counter(types).most_common(1)[0][0]
    level = "HIGH" if score > 50 else "MEDIUM" if score > 15 else "LOW"

    return {
        "risk_score": float(score),
        "risk_level": level,
        "dominant_crime": dominant,
    }
