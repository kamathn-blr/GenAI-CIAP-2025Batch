import os
import time
import logging
import requests
from typing import Optional, Dict, Any

logger = logging.getLogger(__name__)

class GeminiError(Exception):
    """Base exception for Gemini REST API errors."""
    pass

class GeminiAuthError(GeminiError):
    """Raised when the Gemini API key is missing, invalid, or unauthorized (HTTP 401/403)."""
    pass

class GeminiModelNotFoundError(GeminiError):
    """Raised when the requested Gemini model is not found (HTTP 404)."""
    pass

class GeminiRateLimitError(GeminiError):
    """Raised when Gemini API rate limits or quota are exceeded (HTTP 429)."""
    pass

class GeminiSafetyBlockError(GeminiError):
    """Raised when Gemini blocks the response due to safety filters."""
    pass

def get_gemini_config() -> Dict[str, Any]:
    """Retrieve Gemini configuration from environment variables."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "gemini-flash-latest").strip()
    base_url = os.getenv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
    timeout = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "45"))
    max_retries = int(os.getenv("GEMINI_MAX_RETRIES", "2"))
    return {
        "api_key": api_key,
        "model": model,
        "base_url": base_url,
        "timeout": timeout,
        "max_retries": max_retries
    }

def generate_content(
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: float = 0.3,
    max_output_tokens: int = 2048,
    model: Optional[str] = None,
    api_key: Optional[str] = None
) -> str:
    """
    Call the official Google Gemini REST API directly using Python requests.
    Endpoint: POST {GEMINI_BASE_URL}/models/{GEMINI_MODEL}:generateContent
    Headers:
        Content-Type: application/json
        X-goog-api-key: {GEMINI_API_KEY}
    """
    config = get_gemini_config()
    key = api_key or config["api_key"]
    target_model = model or config["model"]
    base_url = config["base_url"]
    timeout = config["timeout"]
    max_retries = config["max_retries"]

    if not key or key in ["YOUR_NEW_API_KEY", "your_gemini_api_key_here"]:
        raise GeminiAuthError(
            "Gemini API key is not configured. Please set a valid GEMINI_API_KEY in your backend/.env file."
        )

    endpoint = f"{base_url}/models/{target_model}:generateContent"

    headers = {
        "Content-Type": "application/json",
        "X-goog-api-key": key
    }

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "temperature": float(temperature),
            "maxOutputTokens": int(max_output_tokens)
        }
    }

    if system_instruction:
        payload["systemInstruction"] = {
            "parts": [
                {"text": system_instruction}
            ]
        }

    attempt = 0
    while True:
        try:
            response = requests.post(
                endpoint,
                headers=headers,
                json=payload,
                timeout=timeout
            )

            # Handle non-200 responses with error classification
            if response.status_code == 200:
                data = response.json()

                # Check for prompt feedback block
                prompt_feedback = data.get("promptFeedback", {})
                if prompt_feedback.get("blockReason"):
                    raise GeminiSafetyBlockError(f"Prompt blocked by Gemini safety: {prompt_feedback.get('blockReason')}")

                candidates = data.get("candidates", [])
                if not candidates:
                    raise GeminiError("Gemini returned no response candidates.")

                candidate = candidates[0]
                finish_reason = candidate.get("finishReason")
                if finish_reason in ["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT"]:
                    raise GeminiSafetyBlockError(f"Response blocked by safety filter ({finish_reason}).")

                parts = candidate.get("content", {}).get("parts", [])
                text_parts = [
                    part["text"].strip()
                    for part in parts
                    if isinstance(part, dict) and "text" in part and part["text"].strip()
                ]

                if not text_parts:
                    raise GeminiError("Gemini returned an empty response.")

                return "\n".join(text_parts).strip()

            elif response.status_code in [401, 403]:
                # Permanent authentication error - do NOT retry
                logger.error("Gemini API authentication failed (HTTP %s). Check GEMINI_API_KEY.", response.status_code)
                raise GeminiAuthError(
                    f"Gemini API authentication failed (HTTP {response.status_code}). Verify GEMINI_API_KEY in backend/.env."
                )

            elif response.status_code == 404:
                # If a deprecated or unavailable model was specified, attempt fallback to gemini-flash-lite-latest
                if target_model != "gemini-flash-lite-latest":
                    logger.warning("Gemini model '%s' returned 404. Attempting automatic fallback to 'gemini-flash-lite-latest'.", target_model)
                    target_model = "gemini-flash-lite-latest"
                    endpoint = f"{base_url}/models/{target_model}:generateContent"
                    attempt += 1
                    continue

                # Model not found on fallback - do NOT retry
                logger.error("Gemini model '%s' not found (HTTP 404).", target_model)
                raise GeminiModelNotFoundError(
                    f"Gemini model '{target_model}' was not found (HTTP 404). Verify GEMINI_MODEL in backend/.env."
                )

            elif response.status_code == 400:
                # Bad request - do NOT retry
                err_msg = "Bad Request"
                try:
                    err_msg = response.json().get("error", {}).get("message", "Bad Request")
                except Exception:
                    pass
                logger.error("Gemini API bad request (HTTP 400): %s", err_msg)
                raise GeminiError(f"Gemini API request rejected (HTTP 400): {err_msg}")

            elif response.status_code in [429, 500, 503]:
                # Temporary rate limit or server error - eligible for retry
                if attempt < max_retries:
                    attempt += 1
                    sleep_time = (2 ** attempt) * 0.5
                    logger.warning("Gemini API returned HTTP %s. Retrying in %ss (attempt %s/%s)...", response.status_code, sleep_time, attempt, max_retries)
                    time.sleep(sleep_time)
                    continue
                else:
                    if response.status_code == 429:
                        raise GeminiRateLimitError("Gemini API quota or rate limit exceeded (HTTP 429). Please try again shortly.")
                    raise GeminiError(f"Gemini server error (HTTP {response.status_code}). Please try again later.")

            else:
                response.raise_for_status()

        except requests.exceptions.Timeout:
            if attempt < max_retries:
                attempt += 1
                sleep_time = (2 ** attempt) * 0.5
                logger.warning("Gemini request timed out. Retrying in %ss (attempt %s/%s)...", sleep_time, attempt, max_retries)
                time.sleep(sleep_time)
                continue
            raise GeminiError(f"Gemini request timed out after {timeout} seconds.")

        except requests.exceptions.ConnectionError as e:
            if attempt < max_retries:
                attempt += 1
                sleep_time = (2 ** attempt) * 0.5
                logger.warning("Connection error to Gemini endpoint. Retrying in %ss...", sleep_time)
                time.sleep(sleep_time)
                continue
            raise GeminiError("Failed to establish connection to Google Gemini API endpoint.")
