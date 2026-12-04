"""Security utilities: authentication, SSRF protection, HMAC signing, and rate limiting."""

import asyncio
import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import socket
import time
from typing import Dict, List, Optional
import urllib.parse
from urllib.parse import urlparse

from dotenv import load_dotenv
from fastapi import HTTPException, Request, status
import httpx

from models import SendRequest


# In-memory sliding window rate limiter for /try
# Stores mapping: client_ip -> list of request timestamps
_RATE_LIMIT_BUCKETS: Dict[str, List[float]] = {}
RATE_LIMIT_MAX_REQUESTS = 3
RATE_LIMIT_WINDOW_SECONDS = 60

# In-memory sliding window rate limiter for /api/send (separate counter)
_SEND_RATE_LIMIT_BUCKETS: Dict[str, List[float]] = {}
SEND_RATE_LIMIT_MAX_REQUESTS = 5
SEND_RATE_LIMIT_WINDOW_SECONDS = 60


def get_client_ip(request: Request) -> str:
    """Extract client IP address, checking X-Forwarded-For before falling back to client host."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        # First IP in X-Forwarded-For chain is the client IP
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def check_rate_limit(request: Request) -> None:
    """
    Enforce 3 requests per 60 seconds rate limit per client IP.
    Raises HTTPException 429 with Retry-After header when exceeded.
    """
    client_ip = get_client_ip(request)
    now = time.time()
    window_start = now - RATE_LIMIT_WINDOW_SECONDS

    timestamps = _RATE_LIMIT_BUCKETS.get(client_ip, [])
    # Filter out timestamps older than the window
    valid_timestamps = [ts for ts in timestamps if ts > window_start]

    if len(valid_timestamps) >= RATE_LIMIT_MAX_REQUESTS:
        oldest_in_window = valid_timestamps[0]
        retry_after = max(1, int(oldest_in_window + RATE_LIMIT_WINDOW_SECONDS - now) + 1)
        _RATE_LIMIT_BUCKETS[client_ip] = valid_timestamps
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests, please try again in a minute",
            headers={"Retry-After": str(retry_after)},
        )

    valid_timestamps.append(now)
    _RATE_LIMIT_BUCKETS[client_ip] = valid_timestamps


def check_send_rate_limit(request: Request) -> None:
    """
    Enforce 5 requests per 60 seconds rate limit per client IP for /api/send.
    Uses a separate counter from /try.
    Raises HTTPException 429 with Retry-After header when exceeded.
    """
    client_ip = get_client_ip(request)
    now = time.time()
    window_start = now - SEND_RATE_LIMIT_WINDOW_SECONDS

    timestamps = _SEND_RATE_LIMIT_BUCKETS.get(client_ip, [])
    valid_timestamps = [ts for ts in timestamps if ts > window_start]

    if len(valid_timestamps) >= SEND_RATE_LIMIT_MAX_REQUESTS:
        oldest_in_window = valid_timestamps[0]
        retry_after = max(1, int(oldest_in_window + SEND_RATE_LIMIT_WINDOW_SECONDS - now) + 1)
        _SEND_RATE_LIMIT_BUCKETS[client_ip] = valid_timestamps
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests, please try again in a minute",
            headers={"Retry-After": str(retry_after)},
        )

    valid_timestamps.append(now)
    _SEND_RATE_LIMIT_BUCKETS[client_ip] = valid_timestamps



def validate_api_key(x_api_key: Optional[str]) -> str:
    """
    Validate the X-API-Key header against configured API_KEYS using constant-time comparison.
    Raises 401 with WWW-Authenticate header if missing, 403 if invalid.
    """
    if not x_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing API key in X-API-Key header",
            headers={"WWW-Authenticate": 'ApiKey realm="API Request Generator"'},
        )

    load_dotenv()
    configured_keys_str = os.getenv("API_KEYS", "")
    valid_keys = [k.strip() for k in configured_keys_str.split(",") if k.strip()]

    # If no keys are configured on the server, deny access
    if not valid_keys:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No API keys are configured on this server",
        )

    # Constant-time comparison against each valid key
    is_valid = any(secrets.compare_digest(x_api_key, valid_key) for valid_key in valid_keys)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid API key",
        )

    return x_api_key


def is_private_or_reserved_ip(ip_str: str) -> bool:
    """Check whether an IP address is private, loopback, link-local, multicast or reserved."""
    try:
        ip = ipaddress.ip_address(ip_str)
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
            or ip.is_unspecified
        )
    except ValueError:
        return True


def validate_webhook_url(url: str) -> str:
    """
    SSRF Protection:
    - Must use HTTPS scheme
    - Must have a valid hostname
    - Cannot target localhost, 127.0.0.1, or private/internal network ranges
    - Resolves DNS and checks IP addresses
    """
    if not url.startswith("https://"):
        raise HTTPException(
            status_code=422,
            detail="webhook_url must start with https://",
        )

    try:
        parsed = urlparse(url)
    except Exception:
        raise HTTPException(
            status_code=422,
            detail="Invalid webhook_url format",
        )

    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(
            status_code=422,
            detail="webhook_url must include a valid host",
        )

    lower_host = hostname.lower()
    if lower_host in {"localhost", "127.0.0.1", "::1"} or lower_host.endswith((".local", ".internal", ".localhost")):
        raise HTTPException(
            status_code=422,
            detail="webhook_url cannot point to localhost or private network domains",
        )

    # Check direct IP addresses or resolve DNS to check for internal IP targets
    try:
        # Check if the host itself is an IP literal
        ip = ipaddress.ip_address(lower_host)
        if is_private_or_reserved_ip(str(ip)):
            raise HTTPException(
                status_code=422,
                detail="webhook_url cannot target private or loopback IP addresses",
            )
    except ValueError:
        # Host is a domain name; resolve host to inspect target IPs
        try:
            addr_info = socket.getaddrinfo(lower_host, parsed.port or 443)
            for item in addr_info:
                sockaddr = item[4]
                ip_resolved = sockaddr[0]
                if is_private_or_reserved_ip(ip_resolved):
                    raise HTTPException(
                        status_code=422,
                        detail="webhook_url cannot resolve to private or loopback IP addresses",
                    )
        except HTTPException:
            raise
        except socket.gaierror:
            # If DNS resolution fails, allow or reject. For safety, reject unresolvable host
            raise HTTPException(
                status_code=422,
                detail=f"Unable to resolve webhook hostname: {lower_host}",
            )
        except Exception:
            pass

    return url


def generate_webhook_signature(payload_bytes: bytes, secret: str) -> str:
    """Compute HMAC-SHA256 signature formatted as sha256=<hex_digest>."""
    digest = hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


async def deliver_webhook(webhook_url: str, payload_bytes: bytes) -> None:
    """
    Deliver signed webhook payload with a 10s timeout before returning API response.
    Never raises an exception; failures are logged with print().
    """
    load_dotenv()
    secret = os.getenv("WEBHOOK_SECRET", "")
    signature = generate_webhook_signature(payload_bytes, secret)

    headers = {
        "Content-Type": "application/json",
        "X-Webhook-Event": "request.generated",
        "X-Webhook-Signature": signature,
        "User-Agent": "API-Request-Generator-Webhook/1.0",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(webhook_url, content=payload_bytes, headers=headers)
            print(f"[Webhook] Sent to {webhook_url} -> Status {response.status_code}")
    except Exception as exc:
        print(f"[Webhook] Delivery failed for {webhook_url}: {exc}")


def is_globally_routable_ip(ip_str: str) -> bool:
    """
    Check if an IP string is a globally routable IP address.
    Rejects private, loopback, link-local (e.g. 169.254.169.254),
    multicast, reserved, unspecified, and IPv6 equivalents.
    """
    try:
        ip = ipaddress.ip_address(ip_str)
        if hasattr(ip, "ipv4_mapped") and ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        return (
            ip.is_global
            and not ip.is_private
            and not ip.is_loopback
            and not ip.is_link_local
            and not ip.is_multicast
            and not ip.is_reserved
            and not ip.is_unspecified
        )
    except ValueError:
        return False


def validate_send_url(url: str) -> None:
    """
    Strict SSRF validation for /api/send:
    - Allow only http and https URLs (reject others with 400).
    - Allow only ports 80 and 443 (default ports if none given; reject others with 400).
    - Reject URLs containing credentials (user:pass@host) with 400.
    - Reject localhost and anything ending in .local or .internal with 403.
    - Check direct IP addresses and resolve hostname; reject with 403 if ANY resolved IP
      is not globally routable.
    - DNS resolution failure raises 502.
    """
    if not url or not isinstance(url, str):
        raise HTTPException(status_code=400, detail="URL must be a non-empty string")

    try:
        parsed = urllib.parse.urlsplit(url)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid URL format")

    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise HTTPException(
            status_code=400,
            detail="Only http and https protocols are allowed",
        )

    # Reject URLs containing credentials (user:pass@host or user@host)
    if parsed.username is not None or parsed.password is not None or ("@" in (parsed.netloc or "")):
        raise HTTPException(
            status_code=400,
            detail="URLs containing user credentials are not allowed",
        )

    # Validate ports: only 80 and 443 allowed (default ports if none given)
    port = parsed.port
    if port is not None:
        if port not in (80, 443):
            raise HTTPException(
                status_code=400,
                detail="Only ports 80 and 443 are allowed",
            )
        if scheme == "http" and port != 80:
            raise HTTPException(
                status_code=400,
                detail="Port 443 is not allowed for http://",
            )
        if scheme == "https" and port != 443:
            raise HTTPException(
                status_code=400,
                detail="Port 80 is not allowed for https://",
            )

    actual_port = port if port is not None else (80 if scheme == "http" else 443)

    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(
            status_code=400,
            detail="Missing or invalid hostname in URL",
        )

    lower_host = hostname.lower()
    if lower_host.startswith("[") and lower_host.endswith("]"):
        clean_host = lower_host[1:-1]
    else:
        clean_host = lower_host

    # Reject localhost and .local / .internal
    if clean_host == "localhost" or clean_host.endswith(".local") or clean_host.endswith(".internal"):
        raise HTTPException(
            status_code=403,
            detail="Requests to private or internal addresses are not allowed",
        )

    # Check if host is direct IP literal
    try:
        ip_obj = ipaddress.ip_address(clean_host)
        if not is_globally_routable_ip(str(ip_obj)):
            raise HTTPException(
                status_code=403,
                detail="Requests to private or internal addresses are not allowed",
            )
    except ValueError:
        pass

    # Resolve hostname with socket.getaddrinfo
    try:
        addr_info = socket.getaddrinfo(clean_host, actual_port, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise HTTPException(
            status_code=502,
            detail="DNS resolution failed for target host",
        )
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Connection or DNS resolution failed",
        )

    if not addr_info:
        raise HTTPException(
            status_code=502,
            detail="DNS resolution returned no addresses",
        )

    for item in addr_info:
        sockaddr = item[4]
        ip_str = sockaddr[0]
        if not is_globally_routable_ip(ip_str):
            raise HTTPException(
                status_code=403,
                detail="Requests to private or internal addresses are not allowed",
            )


def is_binary_content_type(content_type: str) -> bool:
    """Check if the Content-Type header represents binary content."""
    if not content_type:
        return False
    media_type = content_type.split(";")[0].strip().lower()
    if any(media_type.startswith(prefix) for prefix in ("image/", "audio/", "video/")):
        return True
    binary_media_types = {
        "application/octet-stream",
        "application/pdf",
        "application/zip",
        "application/gzip",
        "application/x-tar",
        "application/x-bzip2",
        "application/x-7z-compressed",
        "application/vnd.rar",
        "application/wasm",
    }
    return media_type in binary_media_types


async def _send_request(client: httpx.AsyncClient, req: httpx.Request) -> httpx.Response:
    """Internal helper to dispatch request via httpx client, facilitating unit testing."""
    return await client.send(req, stream=True)


async def execute_proxy_request(payload: SendRequest) -> dict:
    """
    Execute an HTTP request on behalf of the web page with SSRF protection,
    manual redirect handling up to 3 hops, streaming response up to 1 MB,
    and 10-second total timeout.
    """
    start_overall = time.perf_counter()
    TOTAL_TIMEOUT_SECONDS = 10.0
    MAX_REDIRECTS = 3
    MAX_BODY_BYTES = 1024 * 1024  # 1 MB

    # Ignore user-supplied Host, Content-Length, Connection, Transfer-Encoding headers
    IGNORED_HEADERS = {"host", "content-length", "connection", "transfer-encoding"}
    filtered_headers = {}
    for h in payload.headers:
        if h.key.strip().lower() not in IGNORED_HEADERS:
            filtered_headers[h.key.strip()] = h.value

    current_method = payload.method
    current_url = payload.url
    current_headers = dict(filtered_headers)
    current_body = payload.body.encode("utf-8") if payload.body is not None else None
    redirects_followed: List[str] = []

    last_resp = None
    last_req = None
    raw_body = b""
    truncated = False
    total_bytes = 0

    while True:
        # Re-run full SSRF validation on the initial URL and on every redirect target
        validate_send_url(current_url)

        elapsed = time.perf_counter() - start_overall
        remaining_timeout = TOTAL_TIMEOUT_SECONDS - elapsed
        if remaining_timeout <= 0:
            raise HTTPException(status_code=504, detail="Request timed out")

        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(remaining_timeout),
                follow_redirects=False,
            ) as client:
                req = client.build_request(
                    method=current_method,
                    url=current_url,
                    headers=current_headers,
                    content=current_body,
                )
                last_req = req
                resp = await _send_request(client, req)

                if (
                    resp.status_code in (301, 302, 303, 307, 308)
                    and "location" in resp.headers
                    and len(redirects_followed) < MAX_REDIRECTS
                ):
                    location = resp.headers["location"]
                    next_url = urllib.parse.urljoin(current_url, location)
                    redirects_followed.append(next_url)
                    await resp.aclose()

                    # Standard redirect behavior: 303 or 301/302 from POST/PUT/PATCH becomes GET
                    if resp.status_code == 303 or (
                        resp.status_code in (301, 302)
                        and current_method in ("POST", "PUT", "PATCH")
                    ):
                        current_method = "GET"
                        current_body = None

                    current_url = next_url
                    continue

                # Terminal response reached: stream response body up to 1 MB
                chunks = []
                total_bytes = 0
                truncated = False

                try:
                    async for chunk in resp.aiter_bytes():
                        total_bytes += len(chunk)
                        if total_bytes > MAX_BODY_BYTES:
                            excess = total_bytes - MAX_BODY_BYTES
                            chunks.append(chunk[:-excess])
                            truncated = True
                            break
                        chunks.append(chunk)
                finally:
                    await resp.aclose()

                last_resp = resp
                raw_body = b"".join(chunks)
                break

        except HTTPException:
            raise
        except (
            httpx.ConnectTimeout,
            httpx.ReadTimeout,
            httpx.WriteTimeout,
            httpx.PoolTimeout,
            asyncio.TimeoutError,
        ):
            raise HTTPException(status_code=504, detail="Request timed out")
        except (httpx.ConnectError, httpx.NetworkError):
            raise HTTPException(status_code=502, detail="Connection or network failure")
        except Exception:
            raise HTTPException(status_code=502, detail="Failed to communicate with target server")

    elapsed_ms = int(round((time.perf_counter() - start_overall) * 1000))

    # Format headers actually sent and headers received
    request_headers = [{"key": k, "value": v} for k, v in last_req.headers.items()]
    response_headers = [{"key": k, "value": v} for k, v in last_resp.headers.items()]

    # Process response body
    content_type = last_resp.headers.get("content-type", "")
    if is_binary_content_type(content_type):
        body_str = ""
        is_json = False
        note = f"Binary content ({content_type.split(';')[0].strip()}) not displayed"
    else:
        encoding = last_resp.encoding or "utf-8"
        body_str = raw_body.decode(encoding, errors="replace")
        is_json = False
        if body_str:
            try:
                json.loads(body_str)
                is_json = True
            except (ValueError, json.JSONDecodeError):
                is_json = False
        note = None

    return {
        "request": {
            "method": last_req.method,
            "url": str(last_req.url),
            "headers": request_headers,
            "body": payload.body if current_body is not None else None,
        },
        "response": {
            "status": last_resp.status_code,
            "reason": last_resp.reason_phrase or "",
            "headers": response_headers,
            "body": body_str,
            "is_json": is_json,
            "truncated": truncated,
            "size_bytes": total_bytes,
            "time_ms": elapsed_ms,
            "note": note,
        },
        "redirects": redirects_followed,
    }

