from __future__ import annotations

import logging

from app.config import Settings
from app.llm.base import LLMClient, LLMError, LLMReply
from app.llm.openai_compat import OpenAICompatProvider

log = logging.getLogger(__name__)

# Model names are overridable via GROQ_MODEL / GEMINI_MODEL. Defaults are unverified
# against live provider catalogues; confirm them when deploying (Task 13).
# Free-tier quotas are PER MODEL (Groq: 200k tokens/day each; Gemini: 20 requests/day each), so each
# provider tries a chain of models in order. All verified against the live model lists with a
# tool-calling request. GROQ_MODEL / GEMINI_MODEL (comma separated) replace the chain.
DEFAULT_MODELS = {
    "groq": ("openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"),
    "gemini": ("gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-3.1-flash-lite"),   # 3.x last: it rejects replayed tool calls without thought signatures
}
BASE_URLS = {
    "groq": "https://api.groq.com/openai/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/",
}


class FallbackRouter:
    def __init__(self, providers: list[LLMClient]):
        self.providers = providers

    def chat(self, messages: list[dict], tools: list[dict] | None = None,
             temperature: float = 0.2, timeout: float = 25.0) -> LLMReply:
        errors = []
        for provider in self.providers:
            try:
                return provider.chat(messages, tools, temperature, timeout)
            except LLMError as exc:
                errors.append(str(exc))
                log.warning("falling back after: %s", exc)
        raise LLMError("; ".join(errors) or "no LLM provider configured")


def build_llm_from_settings(settings: Settings) -> FallbackRouter:
    keys = {"groq": settings.groq_api_key, "gemini": settings.gemini_api_key}
    def chain(configured: str, default: tuple[str, ...]) -> tuple[str, ...]:
        listed = tuple(m.strip() for m in configured.split(",") if m.strip())
        return listed or default

    models = {"groq": chain(settings.groq_model, DEFAULT_MODELS["groq"]),
              "gemini": chain(settings.gemini_model, DEFAULT_MODELS["gemini"])}
    providers, seen = [], set()
    for name in (settings.llm_primary, settings.llm_fallback):
        if name in seen or name not in BASE_URLS or not keys.get(name):
            continue
        seen.add(name)
        all_keys = [keys[name]]
        extras = {"gemini": settings.gemini_api_keys, "groq": settings.groq_api_keys}[name]
        if extras:             # optional extra keys, tried in order when the earlier one errors
            for extra in extras:
                if extra not in all_keys:
                    all_keys.append(extra)
        for model in models[name]:
            for key in all_keys:
                providers.append(OpenAICompatProvider(name, BASE_URLS[name], key, model))
    return FallbackRouter(providers)
