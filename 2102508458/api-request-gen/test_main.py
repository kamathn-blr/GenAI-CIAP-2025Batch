"""Test suite for API Request Generator."""

import hashlib
import hmac
import json
import os
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

# Set test environment variables before importing app
os.environ["API_KEYS"] = "test_valid_key_1,test_valid_key_2"
os.environ["WEBHOOK_SECRET"] = "test_super_secret"
os.environ["GEMINI_API_KEY"] = "fake_gemini_key_for_testing"

from main import app
from models import GeneratedRequest, HeaderItem, QueryParamItem
import security
from security import generate_webhook_signature, validate_webhook_url


@pytest.fixture(autouse=True)
def reset_rate_limits():
    """Reset the in-memory rate limiting dictionary between tests."""
    security._RATE_LIMIT_BUCKETS.clear()
    security._SEND_RATE_LIMIT_BUCKETS.clear()



@pytest.fixture
def mock_generated_request():
    """Mock return value for generate_api_request."""
    return GeneratedRequest(
        method="GET",
        url="https://api.openweathermap.org/data/2.5/weather",
        headers=[
            HeaderItem(key="Accept", value="application/json")
        ],
        query_params=[
            QueryParamItem(key="q", value="Bengaluru"),
            QueryParamItem(key="appid", value="YOUR_API_KEY"),
            QueryParamItem(key="units", value="metric")
        ],
        body=None,
        explanation="Fetches current weather information for Bengaluru from OpenWeatherMap."
    )


@pytest.mark.asyncio
async def test_health_check():
    """Verify /health returns 200 with status ok."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_ui_serves_html():
    """Verify GET / returns 200 and serves HTML content."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/")
        assert response.status_code == 200
        assert "text/html" in response.headers["content-type"]
        assert "API Request Generator" in response.text


@pytest.mark.asyncio
async def test_api_v1_generate_missing_key():
    """Verify /api/v1/generate returns 401 when X-API-Key is missing, along with WWW-Authenticate header."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/v1/generate",
            json={"prompt": "Get current weather in Paris"}
        )
        assert response.status_code == 401
        assert "WWW-Authenticate" in response.headers
        assert "ApiKey" in response.headers["WWW-Authenticate"]


@pytest.mark.asyncio
async def test_api_v1_generate_invalid_key():
    """Verify /api/v1/generate returns 403 when X-API-Key is invalid."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/v1/generate",
            headers={"X-API-Key": "wrong_invalid_key"},
            json={"prompt": "Get current weather in Paris"}
        )
        assert response.status_code == 403
        assert response.json()["detail"] == "Invalid API key"


@pytest.mark.asyncio
async def test_api_v1_generate_success(mock_generated_request):
    """Verify /api/v1/generate succeeds with valid key and mocked Gemini response."""
    transport = ASGITransport(app=app)
    with patch("main.generate_api_request", new_callable=AsyncMock) as mock_gemini:
        mock_gemini.return_value = mock_generated_request

        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/v1/generate",
                headers={"X-API-Key": "test_valid_key_1"},
                json={"prompt": "Get weather for Bengaluru from OpenWeatherMap"}
            )
            assert response.status_code == 200
            data = response.json()
            assert data["method"] == "GET"
            assert data["url"] == "https://api.openweathermap.org/data/2.5/weather"
            assert len(data["query_params"]) == 3
            assert data["explanation"] != ""


@pytest.mark.asyncio
async def test_generate_alias_backward_compatibility(mock_generated_request):
    """Verify /generate acts as an exact alias for /api/v1/generate."""
    transport = ASGITransport(app=app)
    with patch("main.generate_api_request", new_callable=AsyncMock) as mock_gemini:
        mock_gemini.return_value = mock_generated_request

        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/generate",
                headers={"X-API-Key": "test_valid_key_2"},
                json={"prompt": "Get weather for Bengaluru from OpenWeatherMap"}
            )
            assert response.status_code == 200
            assert response.json()["method"] == "GET"


@pytest.mark.asyncio
async def test_try_prompt_validation():
    """Verify /try validates prompt character bounds (3 to 500 chars)."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Too short (< 3 chars)
        res_short = await client.post("/try", json={"prompt": "hi"})
        assert res_short.status_code == 422

        # Too long (> 500 chars)
        res_long = await client.post("/try", json={"prompt": "a" * 501})
        assert res_long.status_code == 422


@pytest.mark.asyncio
async def test_try_rate_limiting(mock_generated_request):
    """Verify /try rate limiting: allows 3 requests per 60 seconds, 4th returns 429 with Retry-After header."""
    transport = ASGITransport(app=app)
    with patch("main.generate_api_request", new_callable=AsyncMock) as mock_gemini:
        mock_gemini.return_value = mock_generated_request

        async with AsyncClient(transport=transport, base_url="http://test") as client:
            headers = {"X-Forwarded-For": "203.0.113.195"}

            # Requests 1 to 3 should succeed
            for _ in range(3):
                res = await client.post("/try", headers=headers, json={"prompt": "Valid test prompt"})
                assert res.status_code == 200

            # Request 4 should be rate limited
            res_limited = await client.post("/try", headers=headers, json={"prompt": "Valid test prompt"})
            assert res_limited.status_code == 429
            assert "Retry-After" in res_limited.headers
            assert int(res_limited.headers["Retry-After"]) > 0
            assert "Too many requests" in res_limited.json()["detail"]


@pytest.mark.asyncio
async def test_webhook_ssrf_validation():
    """Verify SSRF validation blocks invalid schemes and internal/private targets."""
    from fastapi import HTTPException

    # Scheme not https
    with pytest.raises(HTTPException) as exc_info:
        validate_webhook_url("http://example.com/webhook")
    assert exc_info.value.status_code == 422
    assert "https://" in exc_info.value.detail

    # Localhost
    with pytest.raises(HTTPException) as exc_info:
        validate_webhook_url("https://localhost/webhook")
    assert exc_info.value.status_code == 422

    # Loopback IP
    with pytest.raises(HTTPException) as exc_info:
        validate_webhook_url("https://127.0.0.1:8000/webhook")
    assert exc_info.value.status_code == 422

    # Private IP range
    with pytest.raises(HTTPException) as exc_info:
        validate_webhook_url("https://192.168.1.50/webhook")
    assert exc_info.value.status_code == 422


def test_webhook_signature_generation():
    """Verify HMAC-SHA256 signature generation matches standard crypto hash."""
    payload = b'{"test":"message"}'
    secret = "my_custom_secret"
    expected_hex = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()

    signature = generate_webhook_signature(payload, secret)
    assert signature == f"sha256={expected_hex}"


@pytest.mark.asyncio
async def test_webhook_dispatch_on_generate(mock_generated_request):
    """Verify webhook delivery function is triggered before returning response when webhook_url is supplied."""
    transport = ASGITransport(app=app)
    with patch("main.generate_api_request", new_callable=AsyncMock) as mock_gemini, \
         patch("main.validate_webhook_url") as mock_validate_url, \
         patch("main.deliver_webhook", new_callable=AsyncMock) as mock_deliver:

        mock_gemini.return_value = mock_generated_request
        mock_validate_url.return_value = "https://example.com/webhook"

        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/v1/generate",
                headers={"X-API-Key": "test_valid_key_1"},
                json={
                    "prompt": "Create an issue on GitHub",
                    "webhook_url": "https://example.com/webhook"
                }
            )
            assert response.status_code == 200
            assert mock_deliver.called
            # Verify delivered payload structure
            delivered_bytes = mock_deliver.call_args[0][1]
            delivered_json = json.loads(delivered_bytes.decode("utf-8"))
            assert delivered_json["event"] == "request.generated"
            assert delivered_json["data"]["method"] == "GET"
            assert "id" in delivered_json
            assert "created_at" in delivered_json


# ---------------------------------------------------------------------------
# Tests for POST /api/send
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
@pytest.mark.parametrize("blocked_url", [
    "http://localhost",
    "http://127.0.0.1",
    "http://169.254.169.254",
    "http://10.0.0.5",
    "http://[::1]",
])
async def test_send_blocked_private_and_loopback_ips(blocked_url):
    """Verify /api/send rejects localhost and private/loopback/link-local IPs with 403."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/send",
            json={"method": "GET", "url": blocked_url, "headers": []}
        )
        assert response.status_code == 403
        assert "private or internal" in response.json()["detail"].lower()


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid_url", [
    "file:///etc/passwd",
    "ftp://example.com",
    "http://user:pass@example.com",
    "https://admin:secret@api.com/v1",
    "http://example.com:8080",
    "http://example.com:443",
    "https://example.com:80",
])
async def test_send_blocked_invalid_schemes_ports_and_credentials(invalid_url):
    """Verify /api/send rejects non-http/https schemes, non-standard ports, and credentials with 400."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/send",
            json={"method": "GET", "url": invalid_url, "headers": []}
        )
        assert response.status_code == 400


@pytest.mark.asyncio
async def test_send_blocked_hostname_resolves_to_private_ip():
    """Verify /api/send rejects hostnames whose DNS resolution returns a private/internal IP with 403."""
    transport = ASGITransport(app=app)
    fake_dns_result = [
        (2, 1, 6, '', ('10.20.30.40', 80))
    ]
    with patch("security.socket.getaddrinfo", return_value=fake_dns_result):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "http://internal-corp.example.com", "headers": []}
            )
            assert response.status_code == 403
            assert "private or internal" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_send_blocked_redirect_to_private_ip():
    """Verify /api/send validates redirect targets and rejects redirects to private IPs with 403."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [
        (2, 1, 6, '', ('93.184.216.34', 443))
    ]

    # Mock initial response as 302 redirecting to private AWS metadata IP
    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(
            302,
            headers={"location": "http://169.254.169.254/latest/meta-data/"},
            request=req
        )

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://api.example.com/redirect", "headers": []}
            )
            assert response.status_code == 403
            assert "private or internal" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_send_allowed_normal_https_request():
    """Verify /api/send executes allowed normal HTTPS request and returns structured request & response details."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [
        (2, 1, 6, '', ('93.184.216.34', 443))
    ]

    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(
            200,
            headers={"Content-Type": "application/json", "X-Server-Id": "node-1"},
            content=b'{"message": "Hello from target API"}',
            request=req
        )

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={
                    "method": "POST",
                    "url": "https://api.example.com/items",
                    "headers": [
                        {"key": "X-Client-App", "value": "test-runner"},
                        {"key": "Content-Type", "value": "application/json"}
                    ],
                    "body": '{"item": "book"}'
                }
            )
            assert response.status_code == 200
            data = response.json()

            # Verify request fields
            assert data["request"]["method"] == "POST"
            assert data["request"]["url"] == "https://api.example.com/items"
            assert isinstance(data["request"]["headers"], list)
            req_header_keys = [h["key"].lower() for h in data["request"]["headers"]]
            assert "x-client-app" in req_header_keys
            assert data["request"]["body"] == '{"item": "book"}'

            # Verify response fields
            assert data["response"]["status"] == 200
            assert data["response"]["reason"] == "OK"
            assert isinstance(data["response"]["headers"], list)
            resp_header_keys = [h["key"].lower() for h in data["response"]["headers"]]
            assert "content-type" in resp_header_keys
            assert data["response"]["body"] == '{"message": "Hello from target API"}'
            assert data["response"]["is_json"] is True
            assert data["response"]["truncated"] is False
            assert data["response"]["size_bytes"] == len(b'{"message": "Hello from target API"}')
            assert isinstance(data["response"]["time_ms"], int)
            assert data["response"]["time_ms"] >= 0
            assert data["redirects"] == []


@pytest.mark.asyncio
async def test_send_target_error_status_still_returns_200():
    """Verify /api/send returns 200 even if the target API answers with 404 or 500."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]

    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(
            500,
            headers={"Content-Type": "application/json"},
            content=b'{"error": "Internal Database Error"}',
            request=req
        )

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://api.example.com/fail", "headers": []}
            )
            assert response.status_code == 200
            data = response.json()
            assert data["response"]["status"] == 500
            assert "Internal Database Error" in data["response"]["body"]


@pytest.mark.asyncio
async def test_send_rate_limiting():
    """Verify /api/send allows 5 requests per 60s per client IP, and the 6th returns 429 with Retry-After header."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]

    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(200, headers={}, content=b'{"ok":true}', request=req)

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            headers = {"X-Forwarded-For": "198.51.100.42"}

            # Requests 1 to 5 should succeed
            for _ in range(5):
                res = await client.post(
                    "/api/send",
                    headers=headers,
                    json={"method": "GET", "url": "https://api.example.com/test", "headers": []}
                )
                assert res.status_code == 200

            # Request 6 must return 429
            res_6 = await client.post(
                "/api/send",
                headers=headers,
                json={"method": "GET", "url": "https://api.example.com/test", "headers": []}
            )
            assert res_6.status_code == 429
            assert "Retry-After" in res_6.headers
            assert int(res_6.headers["Retry-After"]) > 0
            assert "Too many requests" in res_6.json()["detail"]


@pytest.mark.asyncio
async def test_send_ignored_headers():
    """Verify Host, Content-Length, Connection, and Transfer-Encoding headers are filtered out."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]
    sent_request = None

    async def mock_send(self, req, *args, **kwargs):
        nonlocal sent_request
        sent_request = req
        return httpx.Response(200, headers={}, content=b"ok", request=req)

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={
                    "method": "POST",
                    "url": "https://api.example.com/data",
                    "headers": [
                        {"key": "Host", "value": "spoofed.com"},
                        {"key": "Connection", "value": "close"},
                        {"key": "Transfer-Encoding", "value": "chunked"},
                        {"key": "Content-Length", "value": "9999"},
                        {"key": "X-Legit-Header", "value": "kept"}
                    ],
                    "body": "payload"
                }
            )
            assert response.status_code == 200
            assert sent_request is not None
            # The host header in sent_request must be the actual target host, not spoofed
            assert sent_request.headers.get("host") == "api.example.com"
            assert sent_request.headers.get("x-legit-header") == "kept"


@pytest.mark.asyncio
async def test_send_input_validation_limits():
    """Verify Pydantic input limits: >30 headers, header value > 4KB, body > 100KB, invalid method return 400."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Invalid method
        res_method = await client.post(
            "/api/send",
            json={"method": "INVALID", "url": "https://api.example.com", "headers": []}
        )
        assert res_method.status_code == 400

        # More than 30 headers
        too_many_headers = [{"key": f"X-Header-{i}", "value": "1"} for i in range(31)]
        res_headers = await client.post(
            "/api/send",
            json={"method": "GET", "url": "https://api.example.com", "headers": too_many_headers}
        )
        assert res_headers.status_code == 400

        # Header value > 4KB (4096 bytes)
        huge_header = [{"key": "X-Big", "value": "x" * 4097}]
        res_hval = await client.post(
            "/api/send",
            json={"method": "GET", "url": "https://api.example.com", "headers": huge_header}
        )
        assert res_hval.status_code == 400

        # Body > 100KB (102400 bytes)
        res_body = await client.post(
            "/api/send",
            json={"method": "POST", "url": "https://api.example.com", "headers": [], "body": "a" * 102401}
        )
        assert res_body.status_code == 400


@pytest.mark.asyncio
async def test_send_binary_content_type():
    """Verify binary content types return an empty body and a note."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]

    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(
            200,
            headers={"Content-Type": "image/png"},
            content=b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR",
            request=req
        )

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://api.example.com/logo.png", "headers": []}
            )
            assert response.status_code == 200
            data = response.json()
            assert data["response"]["body"] == ""
            assert data["response"]["is_json"] is False
            assert data["response"]["note"] is not None
            assert "image/png" in data["response"]["note"]


@pytest.mark.asyncio
async def test_send_truncation_at_1mb():
    """Verify responses larger than 1 MB are truncated at 1 MB with truncated=True."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]
    one_point_two_mb = b"A" * (1024 * 1024 + 5000)

    async def mock_send(self, req, *args, **kwargs):
        return httpx.Response(
            200,
            headers={"Content-Type": "text/plain"},
            content=one_point_two_mb,
            request=req
        )

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://api.example.com/large.txt", "headers": []}
            )
            assert response.status_code == 200
            data = response.json()
            assert data["response"]["truncated"] is True
            assert len(data["response"]["body"].encode("utf-8")) == 1024 * 1024


@pytest.mark.asyncio
async def test_send_dns_failure_returns_502():
    """Verify DNS resolution failure returns 502 without stack traces."""
    import socket

    transport = ASGITransport(app=app)
    with patch("security.socket.getaddrinfo", side_effect=socket.gaierror("Name not known")):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://nonexistent-host-xyz.com", "headers": []}
            )
            assert response.status_code == 502
            assert "dns resolution failed" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_send_timeout_returns_504():
    """Verify request timeout returns 504 without stack traces."""
    import httpx

    transport = ASGITransport(app=app)
    public_dns_result = [(2, 1, 6, '', ('93.184.216.34', 443))]

    async def mock_send(client, req):
        raise httpx.ReadTimeout("Read timed out")

    with patch("security.socket.getaddrinfo", return_value=public_dns_result), \
         patch("security._send_request", new=mock_send):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/send",
                json={"method": "GET", "url": "https://api.example.com/slow", "headers": []}
            )
            assert response.status_code == 504
            assert "timed out" in response.json()["detail"].lower()


