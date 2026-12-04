# API Request Generator

**API Request Generator** is a fast, developer-friendly web application and API service that converts natural language descriptions into precise, structured HTTP API requests with ready-to-run **cURL**, **JavaScript (fetch)**, and **Python (requests)** snippets using Google Gemini.

It also includes a built-in Postman-style **live request sender and response inspector** directly in the web UI, allowing you to edit generated parameters and test endpoints live.

---

## Features

- **Natural Language Parsing**: Describe an API call in plain English (e.g. *"Get current weather for Bengaluru from OpenWeatherMap"*) and get back exact HTTP methods, URLs, query parameters, headers, bodies, and explanations.
- **Ready-to-Run Code Snippets**: Instant, copyable code snippets formatted for:
  - `cURL` (with proper escaping, parameters, and headers)
  - `JavaScript` (modern Fetch API)
  - `Python` (using the popular `requests` library)
- **Live Request Sender & Response Inspector**:
  - Editable request builder (Method dropdown, full URL, dynamic header rows, and body textarea).
  - Inline placeholder detector (warns if `YOUR_API_KEY`, `OWNER/REPO`, etc., remain in the request).
  - Full Postman-like response panel: status badge colored by class (2xx, 3xx, 4xx/5xx), response time in ms, size in B/KB, pretty-printed JSON body, and two-column tables for both Response Headers and Request Headers actually sent.
- **Robust SSRF Protection**:
  - Restricts proxy execution strictly to `http` and `https` protocols and ports `80` and `443`.
  - Rejects URLs containing user credentials (`user:pass@host`).
  - Resolves hostnames and blocks private, loopback, link-local (e.g. `169.254.169.254`), multicast, reserved, and internal domain names (`localhost`, `*.local`, `*.internal`).
  - Manually follows up to 3 redirects, re-running full SSRF validation on every redirect target.
  - Enforces a 10-second total timeout and streams responses up to 1 MB.
- **Zero-Credential Frontend**: The public web UI requires no API keys, tokens, or sign-up. The Gemini API key remains secure on the server.
- **External Integration API (`/api/v1/generate`)**: Authenticated endpoint secured with `X-API-Key` using constant-time comparison (`secrets.compare_digest`).
- **Signed Webhooks**: Optional webhook delivery dispatched prior to response completion, signed using HMAC-SHA256 (`X-Webhook-Signature`).
- **Independent Rate Limiting**:
  - `/try`: Enforces 3 requests per 60 seconds per client IP.
  - `/api/send`: Enforces 5 requests per 60 seconds per client IP with `Retry-After` headers and UI countdown.
- **Gemini Resilience**: Automated fallback between models (`gemini-3.8-flash` -> `gemini-3.5-flash-lite`), 30-second timeouts, and automatic retry on 5xx errors.
- **Deployable Anywhere**: Ready for local execution with Uvicorn or serverless deployment on Vercel.

---

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, Pydantic v2, Uvicorn, HTTPX, python-dotenv
- **AI Engine**: Google Gemini via the official `google-genai` SDK using structured JSON schema output (`response_mime_type="application/json"`)
- **Frontend**: Single-file HTML/CSS/JS served directly by FastAPI at `/` (no build step, no Node.js dependencies, pure modern CSS and DOM manipulation with zero innerHTML usage for XSS immunity)
- **Testing**: Pytest with pytest-asyncio and HTTPX test client

---

## Architecture & Project Structure

```text
api-request-gen/
├── main.py              # FastAPI app, endpoints, middleware, routing
├── models.py            # Pydantic v2 schemas (requests, responses, webhooks, proxy models)
├── security.py          # Auth, rate limiters, SSRF protection, HMAC, proxy execution
├── gemini_service.py    # Google Gemini client, fallback logic, error mapping
├── ui.py                # Modern light-theme HTML/CSS/JS single-file UI
├── test_main.py         # Pytest automated test suite
├── requirements.txt     # Python production and testing dependencies
├── vercel.json          # Vercel serverless deployment configuration
├── .env.example         # Environment variable template
└── .gitignore           # Git ignore rules for virtual environments and secrets
```

---

## Configuration & Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | **Yes** | — | Google Gemini API key obtained from Google AI Studio |
| `GEMINI_MODEL` | No | `gemini-3.8-flash` | Primary Gemini model for structured generation |
| `GEMINI_FALLBACK_MODEL` | No | `gemini-3.5-flash-lite` | Fallback Gemini model when primary encounters 404/429/5xx |
| `API_KEYS` | No | — | Comma-separated list of valid API keys for `/api/v1/generate` |
| `WEBHOOK_SECRET` | No | — | Secret string used for HMAC-SHA256 webhook signatures |

---

## Local Setup & Quickstart

### 1. Clone & Setup Virtual Environment

```bash
git clone <repo-url> api-request-gen
cd api-request-gen

python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure Environment

Create `.env`:
```ini
GEMINI_API_KEY=your_actual_gemini_api_key
API_KEYS=dev_key_123,prod_key_456
WEBHOOK_SECRET=my_webhook_secret_key
```

### 3. Run the Server

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open your browser to:
- **Web UI**: [http://localhost:8000/](http://localhost:8000/)
- **Interactive OpenAPI Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check**: [http://localhost:8000/health](http://localhost:8000/health)

---

## Running the Automated Test Suite

Run all tests with Pytest:

```bash
pytest -v
```

The test suite covers:
- Service health (`/health` returns 200)
- Missing and invalid API keys on `/api/v1/generate` (401 and 403 responses)
- Input prompt validation (minimum 3 characters, maximum bounds)
- Client IP rate limiting for `/try` (3 req/min) and `/api/send` (5 req/min)
- Webhook SSRF validation and HMAC signature generation
- `/api/send` SSRF enforcement (blocks localhost, 127.0.0.1, 169.254.169.254, private RFC1918 IPs, IPv6 loopback, invalid protocols, credentials, and non-standard ports)
- Redirect SSRF protection (re-evaluates every hop and stops redirection to internal IPs)
- Response truncation at 1 MB, binary response handling, and timeout handling (504)

---

## API Reference

### 1. Health Check
```http
GET /health
```
**Response (200 OK):**
```json
{
  "status": "ok"
}
```

---

### 2. Web Playground Endpoint
```http
POST /try
Content-Type: application/json

{
  "prompt": "Get the current weather for Bengaluru from OpenWeatherMap"
}
```
*Note: Rate limited to 3 requests per 60 seconds per IP.*

---

### 3. Live Request Sender Endpoint
```http
POST /api/send
Content-Type: application/json

{
  "method": "GET",
  "url": "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd",
  "headers": [
    {"key": "Accept", "value": "application/json"}
  ],
  "body": null
}
```

**Response (200 OK):**
```json
{
  "request": {
    "method": "GET",
    "url": "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd",
    "headers": [
      {"key": "host", "value": "api.coingecko.com"},
      {"key": "accept", "value": "application/json"}
    ],
    "body": null
  },
  "response": {
    "status": 200,
    "reason": "OK",
    "headers": [
      {"key": "content-type", "value": "application/json"}
    ],
    "body": "{\"bitcoin\":{\"usd\":95420}}",
    "is_json": true,
    "truncated": false,
    "size_bytes": 29,
    "time_ms": 115,
    "note": null
  },
  "redirects": []
}
```
*Note: Public endpoint, rate limited to 5 requests per 60 seconds per IP. Rejects private/internal network addresses.*

---

### 4. External API Generation Endpoint
```http
POST /api/v1/generate
X-API-Key: dev_key_123
Content-Type: application/json

{
  "prompt": "Create a new issue in repository owner/repo with title 'Bug report' and label 'bug'",
  "webhook_url": "https://your-service.com/api/webhook"
}
```

---

## Webhooks & HMAC Verification

When `webhook_url` is provided in `/api/v1/generate`, the server sends a POST request with the following headers:
- `Content-Type: application/json`
- `X-Webhook-Event: request.generated`
- `X-Webhook-Signature: sha256=<hex_hmac>`

### Verifying Signatures in Python
```python
import hashlib
import hmac

def verify_webhook_signature(raw_body: bytes, signature_header: str, secret: str) -> bool:
    """
    Verify incoming webhook HMAC-SHA256 signature.
    Expected signature header format: sha256=<hex_digest>
    """
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected_hex = signature_header.split("sha256=")[1]
    computed_hex = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected_hex, computed_hex)
```

---

## Security Practices

- **Strict SSRF Defense**: Target URLs must use `http` or `https` and standard ports (`80`, `443`). Private, link-local, multicast, and loopback IPs are blocked both directly and via DNS resolution across all redirects.
- **Constant-Time Comparison**: `secrets.compare_digest` prevents timing attacks on API keys.
- **Zero Client Secrets**: No API keys or tokens are stored on the frontend.
- **XSS Protection**: Frontend dynamically updates the DOM using `textContent` and structured DOM nodes without ever evaluating untrusted user/model input as HTML.
- **Fail-Safe Webhook Dispatch**: Webhook network errors or timeouts are trapped and logged without failing the main request generation response.

---

## Deployment to Vercel

The application is structured for instant Vercel Serverless deployment:
- FastAPI instance is named `app` in `main.py`.
- `requirements.txt` is located in the root directory.
- `vercel.json` routes all paths to `@vercel/python`.

### Steps:
1. Install the Vercel CLI:
   ```bash
   npm i -g vercel
   ```
2. Deploy:
   ```bash
   vercel
   ```
3. Set environment variables:
   ```bash
   vercel env add GEMINI_API_KEY
   vercel env add API_KEYS
   vercel env add WEBHOOK_SECRET
   ```
4. Deploy to production:
   ```bash
   vercel --prod
   ```
