from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    environment: str = "development"
    port: int = 8000
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173"
    database_url: str = "sqlite:///./documind.db"
    jwt_secret_key: str = "development-only-change-this-secret"
    jwt_expire_minutes: int = 720
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_base_url: str = "https://api.openai.com/v1"
    max_upload_size: int = 25_000_000
    max_files_per_project: int = 3000
    max_file_size: int = 1_000_000
    max_ai_requests_per_user: int = 30
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)


settings = Settings()
