"""Gemini service integration using the official google-genai SDK."""

import asyncio
import json
import os
from typing import Optional

from dotenv import load_dotenv
from fastapi import HTTPException, status
from google import genai
from google.genai import errors, types

from models import GeneratedRequest

SYSTEM_PROMPT = """You are an expert HTTP API assistant.
Your task is to convert natural language descriptions of API requests into precise, accurate HTTP requests.

Guidelines:
1. Use real, officially documented endpoints and methods for well-known APIs (e.g. GitHub, OpenWeatherMap, CoinGecko, Stripe, Slack, etc.).
2. Never invent or hardcode API keys, passwords, or bearer tokens. Always use clear placeholders like YOUR_API_KEY, YOUR_BEARER_TOKEN, or YOUR_CLIENT_SECRET.
3. If specific resource identifiers (like user IDs, repository names, issue numbers) are omitted in the prompt, use obvious standard placeholders like OWNER/REPO, USER_ID, or RESOURCE_ID.
4. Specify HTTP method (GET, POST, PUT, PATCH, DELETE), full target URL (without query parameters), headers list, query parameters list, request body (valid JSON string if applicable, otherwise null), and a concise 1-2 sentence explanation of the API call."""


def get_gemini_client() -> genai.Client:
    """Initialize and return a Gemini client using the GEMINI_API_KEY environment variable."""
    load_dotenv()
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gemini API key is not configured on the server. Please set GEMINI_API_KEY.",
        )
    return genai.Client(api_key=api_key)


async def generate_api_request(prompt: str) -> GeneratedRequest:
    """
    Generate a structured API request using Gemini with primary and fallback models.

    Resilience:
    - 30-second timeout per attempt.
    - Tries GEMINI_MODEL, then GEMINI_FALLBACK_MODEL.
    - On 5xx: retries once after 1 second, then moves to fallback model.
    - On 404 or 429: moves to fallback model immediately.
    - If all models fail: raises 429 (with Retry-After) if last error was 429, else 503.
    - Never leaks upstream error details or API keys to the client.
    """
    load_dotenv()
    client = get_gemini_client()
    primary_model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    fallback_model = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()

    models_to_try = [primary_model]
    if fallback_model and fallback_model != primary_model:
        models_to_try.append(fallback_model)

    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT,
        response_mime_type="application/json",
        response_schema=GeneratedRequest,
        temperature=0.2,
    )

    last_error_code: Optional[int] = None

    for model_name in models_to_try:
        attempts = 0
        while attempts < 2:
            attempts += 1
            try:
                # Call Gemini async API with 30s timeout
                response = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=config,
                    ),
                    timeout=30.0,
                )

                # Parse and validate response
                if response.text:
                    parsed_request = GeneratedRequest.model_validate_json(response.text)
                    return parsed_request
                raise ValueError("Empty response received from Gemini")

            except asyncio.TimeoutError:
                last_error_code = 504
                # On timeout, move immediately to next model
                break

            except errors.APIError as api_err:
                code = getattr(api_err, "code", None)
                last_error_code = code

                # On 404 or 429, switch to next model immediately
                if code in (404, 429):
                    break

                # On 5xx, retry once after 1s
                if code and code >= 500 and attempts == 1:
                    await asyncio.sleep(1.0)
                    continue

                # After retry or other errors, move to next model
                break

            except Exception as exc:
                # For non-API errors (e.g. JSON validation error), retry once or move on
                if attempts == 1:
                    await asyncio.sleep(1.0)
                    continue
                break

    # If all models failed
    if last_error_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Upstream AI provider rate limit reached. Please try again shortly.",
            headers={"Retry-After": "60"},
        )

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="The AI request generation service is temporarily unavailable. Please try again shortly.",
    )
