from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    MONGODB_URL: str = "mongodb://localhost:27017"
    DB_NAME: str = "crime_alert"
    EXPO_PUSH_URL: str = "https://exp.host/--/api/v2/push/send"
    DBSCAN_EPS_KM: float = 0.5
    DBSCAN_MIN_SAMPLES: int = 5
    GEOFENCE_RADIUS_M: int = 800

    class Config:
        env_file = ".env"


settings = Settings()
