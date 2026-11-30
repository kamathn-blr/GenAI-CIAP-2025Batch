from __future__ import annotations

import json
import logging
import time

import httpx

from app.llm.base import LLMError, LLMReply, ToolCall

log = logging.getLogger(__name__)


class OpenAICompatProvider:
    """Any provider exposing an OpenAI-style /chat/completions endpoint (Groq, Gemini, ...)."""

    def __init__(self, name: str, base_url: str, api_key: str, model: str):
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model

    def chat(self, messages: list[dict], tools: list[dict] | None = None,
             temperature: float = 0.2, timeout: float = 25.0) -> LLMReply:
        payload: dict = {"model": self.model, "messages": messages, "temperature": temperature}
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        for attempt in range(2):
            try:
                resp = httpx.post(f"{self.base_url}/chat/completions", json=payload,
                                  headers={"Authorization": f"Bearer {self.api_key}"},
                                  timeout=timeout)
            except httpx.HTTPError as exc:
                log.warning("llm provider=%s network error: %s", self.name, type(exc).__name__)
                raise LLMError(f"{self.name}: network error ({type(exc).__name__})") from exc
            wait = self._short_wait(resp) if resp.status_code == 429 and attempt == 0 else None
            if wait is None:
                break
            log.info("llm provider=%s rate limited; waiting %.1fs then retrying once", self.name, wait)
            time.sleep(wait)
        if resp.status_code != 200:
            # Never include the body: providers sometimes echo credentials.
            log.warning("llm provider=%s status=%s", self.name, resp.status_code)
            raise LLMError(f"{self.name}: HTTP {resp.status_code}")
        try:
            message = resp.json()["choices"][0]["message"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            log.warning("llm provider=%s malformed response", self.name)
            raise LLMError(f"{self.name}: malformed response") from exc
        calls = [self._tool_call(tc) for tc in (message.get("tool_calls") or [])]
        return LLMReply(message.get("content"), calls, self.name)

    @staticmethod
    def _short_wait(resp: httpx.Response, limit: float = 8.0) -> float | None:
        """Seconds to wait if the provider says the limit lifts soon (per-minute bucket); else None.

        A daily quota advertises hours: that must fail over at once rather than hang the request.
        """
        try:
            wait = float(resp.headers.get("retry-after", ""))
        except ValueError:
            return None
        return wait if 0 < wait <= limit else None

    @staticmethod
    def _tool_call(tc: dict) -> ToolCall:
        fn = tc.get("function", {})
        try:
            args = json.loads(fn.get("arguments") or "{}")
            if not isinstance(args, dict):
                raise ValueError
        except ValueError:
            args = {"_error": "invalid_json"}
        return ToolCall(tc.get("id", ""), fn.get("name", ""), args)
