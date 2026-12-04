"""Main FastAPI application for API Request Generator."""

from datetime import datetime, timezone
import json
import os
from typing import Optional
import uuid

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Request, Response, Security, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import APIKeyHeader

from gemini_service import generate_api_request
from models import (
    ErrorResponse,
    GeneratedRequest,
    GenerateRequest,
    HealthResponse,
    SendRequest,
    SendResponse,
    TryRequest,
    WebhookPayload,
)
from security import (
    check_rate_limit,
    check_send_rate_limit,
    deliver_webhook,
    execute_proxy_request,
    validate_api_key,
    validate_webhook_url,
)
from ui import get_html_page

# Load environment variables from .env if present
load_dotenv()

# OpenAPI security scheme definition
api_key_header_scheme = APIKeyHeader(
    name="X-API-Key",
    auto_error=False,
    description="API Key required for external integrations (/api/v1/generate)",
)

app = FastAPI(
    title="API Request Generator",
    description="""
**API Request Generator** transforms natural language descriptions into precise, production-ready HTTP API requests using Google Gemini.

### Key Capabilities
- **Natural Language Parsing**: Generates method, URL, headers, query parameters, body, and concise explanation.
- **Ready-to-run Snippets**: cURL commands, Fetch API calls, and Python (requests) code.
- **Webhook Notifications**: Dispatches HMAC-SHA256 signed event payloads directly to your endpoint upon generation.
- **Safety First**: Only generates request specifications; never transmits requests to target APIs.
    """,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# Optional CORS setup for cross-origin developer tools
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_RESPONSES = {
    401: {"model": ErrorResponse, "description": "Missing X-API-Key header"},
    403: {"model": ErrorResponse, "description": "Invalid API key or unauthorized"},
    422: {"model": ErrorResponse, "description": "Validation error or invalid webhook target"},
    429: {"model": ErrorResponse, "description": "Rate limit exceeded (returns Retry-After header)"},
    502: {"model": ErrorResponse, "description": "Upstream gateway error"},
    503: {"model": ErrorResponse, "description": "AI generation service temporarily unavailable"},
}


@app.get(
    "/",
    response_class=HTMLResponse,
    summary="Web UI Playground",
    description="Serves the single-file, interactive HTML/CSS/JS frontend application.",
    include_in_schema=False,
)
async def serve_ui() -> HTMLResponse:
    """Serve the single-file frontend web page."""
    return HTMLResponse(content=get_html_page(), status_code=200)


@app.get(
    "/health",
    response_model=HealthResponse,
    summary="Health Check",
    tags=["System"],
)
async def health_check() -> HealthResponse:
    """Return service health status."""
    return HealthResponse(status="ok")


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Return 400 for invalid input on /api/send, and standard 422 for other endpoints."""
    if request.url.path == "/api/send":
        return JSONResponse(
            status_code=400,
            content={"detail": "Invalid input"},
        )
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors()},
    )


@app.post(
    "/try",
    response_model=GeneratedRequest,
    summary="Web Playground Generator",
    description="Public generation endpoint used strictly by the web UI with IP rate limiting.",
    include_in_schema=False,
)
async def try_generate(request: Request, payload: TryRequest) -> GeneratedRequest:
    """
    Public generation endpoint for the web page:
    - No API key required.
    - Rate limited to 3 requests per 60 seconds per client IP.
    - Returns 429 with Retry-After header when rate limit is exceeded.
    - No webhook dispatch support.
    """
    check_rate_limit(request)
    return await generate_api_request(payload.prompt)


@app.post(
    "/api/send",
    response_model=SendResponse,
    summary="Execute HTTP Request Proxy",
    description="Public execution endpoint used by the web page to execute HTTP requests on behalf of the user.",
    include_in_schema=False,
)
async def send_proxy_request(request: Request, payload: SendRequest) -> SendResponse:
    """
    Public execution endpoint:
    - No API key required (public web endpoint).
    - Rate limited to 5 requests per 60 seconds per client IP.
    - SSRF protected: only http/https, ports 80/443, no private/internal IPs.
    - Follows up to 3 redirects manually with validation on every redirect target.
    - Returns 200 with full request and response details whenever target answered.
    """
    check_send_rate_limit(request)
    result = await execute_proxy_request(payload)
    return SendResponse.model_validate(result)



@app.post(
    "/api/v1/generate",
    response_model=GeneratedRequest,
    responses=API_RESPONSES,
    summary="Generate API Request (Authenticated)",
    tags=["Generation"],
)
async def generate_v1(
    payload: GenerateRequest,
    x_api_key: Optional[str] = Security(api_key_header_scheme),
) -> GeneratedRequest:
    """
    Generate a structured HTTP API request specification for external applications.

    - **Authentication**: Requires a valid `X-API-Key` header verified with constant-time comparison.
    - **Prompt**: Natural language description of the API call (3-1000 characters).
    - **Webhooks**: Optional HTTPS URL. If supplied, a signed event payload is dispatched before the response returns.
    """
    validate_api_key(x_api_key)

    if payload.webhook_url:
        validate_webhook_url(payload.webhook_url)

    # Generate request using Gemini
    generated = await generate_api_request(payload.prompt)

    # Deliver signed webhook if webhook_url is specified
    if payload.webhook_url:
        webhook_event = WebhookPayload(
            id=str(uuid.uuid4()),
            event="request.generated",
            created_at=datetime.now(timezone.utc).isoformat(),
            data=generated,
        )
        payload_bytes = json.dumps(webhook_event.model_dump()).encode("utf-8")
        await deliver_webhook(payload.webhook_url, payload_bytes)

    return generated


@app.post(
    "/generate",
    response_model=GeneratedRequest,
    responses=API_RESPONSES,
    summary="Generate API Request (Backward Compatible Alias)",
    tags=["Generation"],
    deprecated=False,
)
async def generate_alias(
    payload: GenerateRequest,
    x_api_key: Optional[str] = Security(api_key_header_scheme),
) -> GeneratedRequest:
    """Backward compatibility alias for `/api/v1/generate`."""
    return await generate_v1(payload=payload, x_api_key=x_api_key)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
