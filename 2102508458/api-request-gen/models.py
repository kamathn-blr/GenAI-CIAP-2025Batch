"""Pydantic schemas and data models for API Request Generator."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class HeaderItem(BaseModel):
    """Key-value representation of an HTTP header."""
    key: str = Field(..., description="Header name, e.g. Content-Type or Authorization")
    value: str = Field(..., description="Header value or placeholder")


class QueryParamItem(BaseModel):
    """Key-value representation of a URL query parameter."""
    key: str = Field(..., description="Query parameter name")
    value: str = Field(..., description="Query parameter value")


class GeneratedRequest(BaseModel):
    """Structured representation of a generated HTTP request."""
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE"] = Field(
        ..., description="HTTP Method (GET, POST, PUT, PATCH, DELETE)"
    )
    url: str = Field(..., description="Target endpoint URL (base URL or URL without query string)")
    headers: List[HeaderItem] = Field(
        default_factory=list, description="List of required HTTP headers"
    )
    query_params: List[QueryParamItem] = Field(
        default_factory=list, description="List of URL query parameters"
    )
    body: Optional[str] = Field(
        default=None,
        description="Request body as formatted JSON string, or null if no body is required"
    )
    explanation: str = Field(
        ...,
        description="1-2 sentences explaining the endpoint, authentication, and behavior"
    )


class TryRequest(BaseModel):
    """Request payload for the public /try web playground."""
    prompt: str = Field(
        ...,
        min_length=3,
        max_length=500,
        description="Natural language description of the API request (3-500 characters)"
    )


class GenerateRequest(BaseModel):
    """Request payload for the authenticated /api/v1/generate endpoint."""
    prompt: str = Field(
        ...,
        min_length=3,
        max_length=1000,
        description="Natural language description of the API call to generate"
    )
    webhook_url: Optional[str] = Field(
        default=None,
        description="Optional HTTPS webhook URL to receive an asynchronous notification of the result"
    )


class WebhookPayload(BaseModel):
    """Structure sent to the webhook URL upon successful request generation."""
    id: str = Field(..., description="Unique event identifier (UUID4)")
    event: str = Field(default="request.generated", description="Event type name")
    created_at: str = Field(..., description="UTC ISO-8601 timestamp")
    data: GeneratedRequest = Field(..., description="The generated request payload")


class HealthResponse(BaseModel):
    """Health check response."""
    status: str = Field(default="ok", description="Service health status")


class ErrorResponse(BaseModel):
    """Standard error response."""
    detail: str = Field(..., description="Error message description")


class SendRequestHeader(BaseModel):
    """Header item for proxy execution."""
    key: str = Field(..., min_length=1, max_length=1000, description="Header name")
    value: str = Field(..., max_length=4096, description="Header value (max 4KB)")


class SendRequest(BaseModel):
    """Request payload for the proxy /api/send endpoint."""
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"] = Field(
        ..., description="HTTP method"
    )
    url: str = Field(..., description="Target URL (http or https)")
    headers: List[SendRequestHeader] = Field(
        default_factory=list,
        max_length=30,
        description="Headers list (max 30 headers)"
    )
    body: Optional[str] = Field(
        default=None,
        max_length=102400,
        description="Request body (max 100KB)"
    )


class ExecutedRequestDetail(BaseModel):
    """Details of the HTTP request actually sent by httpx."""
    method: str
    url: str
    headers: List[HeaderItem]
    body: Optional[str] = None


class ExecutedResponseDetail(BaseModel):
    """Details of the HTTP response received from the target server."""
    status: int
    reason: str
    headers: List[HeaderItem]
    body: str
    is_json: bool
    truncated: bool
    size_bytes: int
    time_ms: int
    note: Optional[str] = None


class SendResponse(BaseModel):
    """Full execution response returned by /api/send."""
    request: ExecutedRequestDetail
    response: ExecutedResponseDetail
    redirects: List[str] = Field(default_factory=list)

