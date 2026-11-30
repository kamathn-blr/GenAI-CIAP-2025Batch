from app.config import get_settings
from app.llm.router import FallbackRouter, build_llm_from_settings


def get_llm() -> FallbackRouter:
    """FastAPI dependency; tests override it with a scripted fake."""
    return build_llm_from_settings(get_settings())
