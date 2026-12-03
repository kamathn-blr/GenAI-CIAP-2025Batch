import os
from flask import current_app
from app.ai.base import AIProvider
from app.ai.gemini_provider import GeminiProvider

def get_ai_provider() -> AIProvider:
    """Factory function to instantiate the configured AI provider."""
    provider_name = os.getenv("AI_PROVIDER", "gemini").lower()
    api_key = os.getenv("GEMINI_API_KEY", "")
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    if current_app:
        api_key = current_app.config.get("GEMINI_API_KEY") or api_key
        model = current_app.config.get("GEMINI_MODEL") or model
        provider_name = current_app.config.get("AI_PROVIDER") or provider_name

    if provider_name == "gemini":
        return GeminiProvider(api_key=api_key, model=model)
    else:
        # Default fallback to Gemini
        return GeminiProvider(api_key=api_key, model=model)
