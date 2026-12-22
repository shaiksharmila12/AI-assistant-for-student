"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Typed application settings loaded from `.env` and environment."""

    APP_NAME: str = "College AI Assistant"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    SECRET_KEY: str = "dev-secret-key-change-in-production-min-32-chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    ALLOW_PRIVILEGED_REGISTRATION: bool = True

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'storage' / 'college_ai.db').as_posix()}"
    MONGODB_URI: str = ""
    MONGODB_DATABASE: str = "college_ai"
    CHROMA_PERSIST_DIR: str = str(BASE_DIR / "storage" / "chroma_db")
    UPLOAD_DIR: str = str(BASE_DIR / "storage" / "uploads")
    MAX_UPLOAD_MB: int = 25

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # AI / LLM settings
    LLM_PROVIDER: str = "openai"  # openai | gemini | ollama
    LLM_MODEL: str = "gpt-4o-mini"
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    GEMINI_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"

    # Embedding settings
    EMBEDDING_PROVIDER: str = "local"  # local | openai | gemini
    LOCAL_EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    GEMINI_EMBEDDING_MODEL: str = "models/text-embedding-004"

    # RAG tuning
    CHUNK_SIZE: int = 900
    CHUNK_OVERLAP: int = 150
    RAG_TOP_K: int = 5
    RAG_SIMILARITY_THRESHOLD: float = 0.25

    # Notification scheduler
    REMINDER_POLL_INTERVAL_SECONDS: int = 60

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Path(settings.CHROMA_PERSIST_DIR).mkdir(parents=True, exist_ok=True)
    Path(BASE_DIR / "storage").mkdir(parents=True, exist_ok=True)
    return settings
