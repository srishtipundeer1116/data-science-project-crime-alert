from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import GEOSPHERE
from app.config import settings
import logging

logger = logging.getLogger(__name__)

client: AsyncIOMotorClient = None
db = None


async def connect_db():
    global client, db
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    db = client[settings.DB_NAME]

    # Ensure 2dsphere indexes for geospatial queries
    await db.crimes.create_index([("location", GEOSPHERE)])
    await db.hotspots.create_index([("center", GEOSPHERE)])
    logger.info("Connected to MongoDB and ensured geo indexes")


async def close_db():
    global client
    if client:
        client.close()
        logger.info("MongoDB connection closed")


def get_db():
    return db
