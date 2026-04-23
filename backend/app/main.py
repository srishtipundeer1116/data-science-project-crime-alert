from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.db.mongo import connect_db, close_db
from app.routes import crimes, hotspots, safety
from app.routes.hotspots import _do_recompute
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()

    # Nightly DBSCAN recomputation at 2 AM
    scheduler.add_job(_do_recompute, "cron", hour=2, minute=0, id="nightly_dbscan")
    scheduler.start()
    logger.info("Scheduler started")

    yield

    scheduler.shutdown()
    await close_db()


app = FastAPI(
    title="Crime Alert API",
    description="Geo-spatial crime analysis and predictive alerting backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # Restrict in production
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(crimes.router)
app.include_router(hotspots.router)
app.include_router(safety.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "crime-alert-api"}
