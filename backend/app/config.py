"""Runtime configuration, read from environment variables (prefix ``RISE_``)."""

from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

INSECURE_DEV_SECRET = "dev-insecure-secret-change-me-0000000000"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="RISE_", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite:///./rise-dev.db"

    # Auth
    secret_key: str = INSECURE_DEV_SECRET
    access_token_minutes: int = 60 * 24 * 14

    # Fernet key used to encrypt provider tokens at rest. Generate with:
    #   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    token_encryption_key: str | None = None

    # Comma-separated OAuth client IDs accepted for "Sign in with Google" ID tokens.
    google_signin_client_ids: str = ""
    # OAuth client used for Google Calendar access (server-side code exchange).
    google_oauth_client_id: str | None = None
    google_oauth_client_secret: str | None = None
    # Google Maps Platform key with the Routes API enabled.
    google_maps_api_key: str | None = None

    cors_origins: str = ""

    @property
    def signin_client_ids(self) -> list[str]:
        return [c.strip() for c in self.google_signin_client_ids.split(",") if c.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [c.strip() for c in self.cors_origins.split(",") if c.strip()]

    @property
    def google_calendar_configured(self) -> bool:
        return bool(self.google_oauth_client_id and self.google_oauth_client_secret and self.token_encryption_key)

    @model_validator(mode="after")
    def _refuse_insecure_production(self) -> "Settings":
        if self.environment == "production":
            if self.secret_key == INSECURE_DEV_SECRET or len(self.secret_key) < 32:
                raise ValueError("RISE_SECRET_KEY must be set to a random value of at least 32 characters in production")
            if self.database_url.startswith("sqlite"):
                raise ValueError("Use PostgreSQL (RISE_DATABASE_URL) in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
