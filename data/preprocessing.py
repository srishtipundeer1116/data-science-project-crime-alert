"""
preprocessing.py
----------------
Cleans the Kaggle Delhi Crime dataset and inserts records into MongoDB
with proper GeoJSON 2dsphere formatting.

Usage:
    python data/preprocessing.py --csv data/delhi_crime.csv
"""
import argparse
import asyncio
import logging
import pandas as pd
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import GEOSPHERE

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MONGODB_URL = "mongodb://localhost:27017"
DB_NAME = "crime_alert"

SEVERITY_WEIGHTS = {
    "theft": 1,
    "robbery": 3,
    "sexual_harassement": 5,
    "assualt_murders": 7,
    "rape": 8,
    "murder": 10,
    "gangrape": 10,
}

CRIME_COLUMNS = [
    "murder", "rape", "gangrape", "robbery",
    "theft", "assualt_murders", "sexual_harassement",
]


def load_and_clean(csv_path: str) -> pd.DataFrame:
    logger.info("Loading %s", csv_path)
    df = pd.read_csv(csv_path)

    # ── Standardise column names ────────────────────────────────────────────
    df.columns = df.columns.str.strip().str.lower().str.replace(" ", "_")

    # Rename common variant spellings
    rename_map = {
        "nm_pol": "district",
        "long": "long",
        "lat": "lat",
    }
    df.rename(columns=rename_map, inplace=True)

    # ── Drop rows missing location or district ───────────────────────────────
    df.dropna(subset=["lat", "long", "district"], inplace=True)
    df.drop_duplicates(inplace=True)

    # ── Validate coordinates (Delhi bounding box) ────────────────────────────
    df = df[(df["lat"].between(28.4, 28.9)) & (df["long"].between(76.8, 77.4))]

    logger.info("Clean dataset shape: %s", df.shape)
    return df


def df_to_crime_docs(df: pd.DataFrame) -> list[dict]:
    """Explode wide-format crime columns into individual crime documents."""
    docs = []
    for _, row in df.iterrows():
        for crime_type in CRIME_COLUMNS:
            if crime_type not in df.columns:
                continue
            count = int(row.get(crime_type, 0) or 0)
            if count == 0:
                continue
            docs.append({
                "district": str(row["district"]).strip().upper(),
                "crime_type": crime_type,
                "crime_count": count,
                "severity_weight": SEVERITY_WEIGHTS.get(crime_type, 1),
                "location": {
                    "type": "Point",
                    "coordinates": [float(row["long"]), float(row["lat"])],
                },
                "risk_score": float(count * SEVERITY_WEIGHTS.get(crime_type, 1)),
            })
    logger.info("Generated %d crime documents", len(docs))
    return docs


async def insert_to_mongo(docs: list[dict], mongodb_url: str, db_name: str):
    client = AsyncIOMotorClient(mongodb_url)
    db = client[db_name]

    await db.crimes.create_index([("location", GEOSPHERE)])
    logger.info("2dsphere index ensured on crimes.location")

    # Clear existing data before reload
    await db.crimes.delete_many({})

    if docs:
        result = await db.crimes.insert_many(docs)
        logger.info("Inserted %d documents into crimes collection", len(result.inserted_ids))

    client.close()


async def main(csv_path: str, mongodb_url: str, db_name: str):
    df = load_and_clean(csv_path)
    docs = df_to_crime_docs(df)
    await insert_to_mongo(docs, mongodb_url, db_name)
    logger.info("Preprocessing complete ✓")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preprocess Delhi crime CSV into MongoDB")
    parser.add_argument("--csv", required=True, help="Path to delhi_crime.csv")
    parser.add_argument("--mongo", default=MONGODB_URL, help="MongoDB URL")
    parser.add_argument("--db", default=DB_NAME, help="Database name")
    args = parser.parse_args()

    asyncio.run(main(args.csv, args.mongo, args.db))
