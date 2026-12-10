"""Application settings, loaded from environment variables / .env (never hardcoded)."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", Path(__file__).resolve().parents[2] / ".env"), env_file_encoding="utf-8", extra="ignore")

    app_name: str = "DukaanAI API"
    environment: str = Field(default="development", description="development | production | test")

    # Database. "mongomock://" runs an in-memory MongoDB-compatible store (dev/demo only).
    mongodb_uri: str = "mongomock://"
    mongodb_db: str = "dukaanai"

    # Auth
    jwt_secret: str = "change-me-in-env"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7

    # Gemini (server-side only)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash"
    gemini_fallback_model: str = "gemini-3.5-flash-lite"  # used when the main model's daily quota runs out
    gemini_thinking_level: str = "low"  # Gemini 3 models: minimal|low|medium|high; empty = model default
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = 768

    # Limits
    rate_limit_per_minute: int = 120
    ai_rate_limit_per_minute: int = 20
    ai_daily_request_quota: int = 300
    max_upload_mb: int = 10
    agent_max_steps: int = 8

    # RAG
    rag_chunk_size: int = 1000
    rag_chunk_overlap: int = 150
    rag_top_k: int = 5
    rag_min_score: float = 0.35

    cors_origins: str = "*"
    use_system_truststore: bool = False

    @property
    def ai_enabled(self) -> bool:
        return bool(self.gemini_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
