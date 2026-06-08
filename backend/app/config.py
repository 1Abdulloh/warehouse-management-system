from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "Система управления складом"
    api_prefix: str = "/api"
    secret_key: str = "warehouse-secret-key-change-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    data_dir: Path = Path(__file__).parent.parent / "data"
    db_filename: str = "warehouse.db"

    class Config:
        env_file = ".env"


settings = Settings()
