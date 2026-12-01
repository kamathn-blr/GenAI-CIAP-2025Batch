# Code Optimisation & Complexity Explanation Assistant
## REST API Documentation (BTIN337 Gen AI Applications, CIA-P)

This document provides complete, formal REST API documentation for the **Code Optimisation and Complexity Explanation Assistant**. It enables client applications, developer scripts, and external tools to programmatically analyze code, calculate Big-O algorithmic complexity, receive optimized implementations, and subscribe to webhook event dispatches.

---

## 1. Environments & Base URLs

| Environment | Base URL | Protocol | Notes |
|---|---|---|---|
| **Production (Vercel)** | `https://code-optimiser-api.vercel.app` | HTTPS | Serverless Python 3.12 deployment |
| **Local Development** | `http://localhost:5001` | HTTP | Local Flask server |

All API payloads are sent and received as **JSON** with header `Content-Type: application/json`.

---

## 2. Authentication & Authorization

All external `/api/v1/*` endpoints are protected by structured API-key authentication using the custom `X-API-Key` HTTP header.

### 2.1 Authentication Header
```http
X-API-Key: YOUR_API_KEY
```

### 2.2 Difference Between 401 and 403 (Viva Concept)
- **HTTP 401 Unauthorized (`AUTH_KEY_MISSING`):** Returned when the client fails to provide the `X-API-Key` header entirely. The server cannot authenticate who the caller is.
- **HTTP 403 Forbidden (`AUTH_KEY_INVALID`):** Returned when the `X-API-Key` header is present, but the key does not match any authorized client key. The server knows an attempt was made, but denies permission.

### 2.3 Timing-Attack Resistance
Authentication uses Python's `hmac.compare_digest` in `backend/auth.py`. This ensures constant-time execution, preventing side-channel attackers from deducing secret keys by measuring nanosecond comparison differences.

---

## 3. Endpoints Overview

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/` | None | Root service metadata and link to API docs |
| `GET` | `/api/health` | None | Health check probe |
| `GET` | `/api/docs` | None | Self-describing list of all available endpoints |
| `POST` | `/api/analyze` | None (CORS Restricted) | Analysis endpoint for the React web frontend |
| `POST` | `/api/v1/analyze` | `X-API-Key` | Versioned external API analysis (auto-fires webhooks) |
| `POST` | `/api/v1/webhooks` | `X-API-Key` | Register an HTTPS webhook listener URL |
| `GET` | `/api/v1/webhooks` | `X-API-Key` | List all webhooks registered by the calling API key |
| `DELETE` | `/api/v1/webhooks/<id>` | `X-API-Key` | Remove a registered webhook by ID |
| `POST` | `/api/v1/webhooks/test` | `X-API-Key` | Trigger a test webhook dispatch (`webhook.test`) |

---

## 4. Response & Error Format

Every error returned by the API follows a standard structure:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE_STRING",
    "message": "Human-readable explanation of what went wrong."
  }
}
```

### 4.1 HTTP Status Codes Table

| Code | Status | Meaning in this API |
|---|---|---|
| `200` | OK | Successful request (retrieval, analysis, deletion) |
| `201` | Created | Successfully created a new webhook resource |
| `400` | Bad Request | Missing body, empty code, invalid JSON, or unsupported language |
| `401` | Unauthorized | Missing `X-API-Key` authentication header (`AUTH_KEY_MISSING`) |
| `403` | Forbidden | Provided `X-API-Key` is invalid or unrecognized (`AUTH_KEY_INVALID`) |
| `404` | Not Found | Route does not exist, or target webhook ID was not found |
| `405` | Method Not Allowed | Wrong HTTP verb used on the endpoint (e.g. GET instead of POST) |
| `413` | Payload Too Large | Submitted code exceeds the `MAX_CODE_CHARS` limit (default 8,000) |
| `422` | Unprocessable Entity | AI output failed schema validation after automated retry |
| `429` | Too Many Requests | Rate limit exceeded (or Gemini upstream quota exceeded) |
| `500` | Internal Server Error | Unexpected server error or missing Gemini API key configuration |
| `502` | Bad Gateway | Gemini AI upstream service is unavailable or timed out |

---

## 5. Endpoints Reference

### 5.1 Root Information: `GET /`
Returns service name, version, and location of API docs.
```bash
curl -X GET https://code-optimiser-api.vercel.app/
```
**Response (200 OK):**
```json
{
  "service": "code-optimiser-backend",
  "version": "1.0.0",
  "status": "ok",
  "docs": "/api/docs"
}
```

---

### 5.2 Health Check: `GET /api/health`
Verifies backend server availability and reports the operational readiness of primary and fallback AI providers as booleans.
```bash
curl -X GET https://code-optimiser-api.vercel.app/api/health
```
**Response (200 OK):**
```json
{
  "service": "code-optimiser-backend",
  "status": "ok",
  "version": "1.0.0",
  "ai_providers": {
    "gemini": true,
    "groq": true
  }
}
```

---

### 5.3 Interactive Documentation: `GET /api/docs`
Returns a machine-readable array of all API routes, methods, authentication requirements, and purposes.
```bash
curl -X GET https://code-optimiser-api.vercel.app/api/docs
```

---

### 5.4 Website Analysis: `POST /api/analyze`
Used by the browser UI. Does not require an API key; protected by CORS restrictions. Automatically uses GroqCloud if Gemini is unavailable or rate-limited.

**Request:**
```bash
curl -X POST https://code-optimiser-api.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "language": "python",
    "code": "def find_dup(arr):\n    return len(arr) != len(set(arr))"
  }'
```

---

### 5.5 Versioned Analysis: `POST /api/v1/analyze`
Authenticated endpoint for external callers. Automatically dispatches an `analysis.completed` event to all registered webhooks for the calling client upon completion. Includes AI provider attribution (`gemini` or `groq`) and fallback status.

**Request:**
```bash
curl -X POST https://code-optimiser-api.vercel.app/api/v1/analyze \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{
    "language": "python",
    "code": "def bubble_sort(arr):\n    for i in range(len(arr)):\n        for j in range(len(arr)-i-1):\n            if arr[j] > arr[j+1]: arr[j], arr[j+1] = arr[j+1], arr[j]\n    return arr"
  }'
```

**Response (200 OK - Gemini Primary):**
```json
{
  "success": true,
  "analysis_id": "a1b2c3d4",
  "language": "python",
  "provider": "gemini",
  "fallback_used": false,
  "disclaimer": "AI-generated complexity analysis may be an estimate and should be verified, especially for complex or non-trivial code.",
  "result": {
    "summary": "Sorts a list in ascending order using the bubble sort algorithm.",
    "time_complexity": {
      "notation": "O(n^2)",
      "best": "O(n^2)",
      "average": "O(n^2)",
      "worst": "O(n^2)",
      "case_explanation": {
        "best": "Already sorted list still executes all nested comparison iterations without early termination.",
        "average": "Randomly ordered list requires quadratic comparisons on average.",
        "worst": "Reverse sorted list executes the maximum number of comparisons and swaps."
      },
      "derivation": {
        "method": "Summation of loop costs",
        "recurrence_relation": "T(n) = Sum_{i=0}^{n-1} Sum_{j=0}^{n-i-2} c",
        "steps": [
          "Step 1: Define n as the number of elements in arr.",
          "Step 2: Outer loop index i runs from 0 to n-1 (n iterations).",
          "Step 3: Inner loop index j runs from 0 to n-i-2, executing (n - 1 - i) steps.",
          "Step 4: Total comparisons = Sum_{i=0}^{n-1} (n-1-i) = n*(n-1)/2.",
          "Step 5: n*(n-1)/2 = n^2/2 - n/2, which is O(n^2). NOTE: 'Recursion tree' is NOT a valid method label — it may appear inside steps as a tool, but derivation.method must be one of: 'Master\\'s theorem', 'Substitution method', 'Summation of loop costs'."
        ],
        "conclusion": "Total time complexity is O(n^2) derived from arithmetic progression summation."
      },
      "line_analysis": [
        {"line": 1, "code": "def bubble_sort(arr):", "cost": "O(1)", "times": "1", "total": "O(1)"},
        {"line": 2, "code": "for i in range(len(arr)):", "cost": "O(1)", "times": "n", "total": "O(n)"},
        {"line": 3, "code": "for j in range(len(arr)-i-1):", "cost": "O(1)", "times": "n*(n-1)/2", "total": "O(n^2)"},
        {"line": 4, "code": "if arr[j] > arr[j+1]:", "cost": "O(1)", "times": "n*(n-1)/2", "total": "O(n^2)"},
        {"line": 5, "code": "arr[j], arr[j+1] = arr[j+1], arr[j]", "cost": "O(1)", "times": "~n*(n-1)/2", "total": "O(n^2)"},
        {"line": 6, "code": "return arr", "cost": "O(1)", "times": "1", "total": "O(1)"}
      ]
    },
    "space_complexity": {
      "notation": "O(1)",
      "worst": "O(1)",
      "auxiliary": "O(1)",
      "input_space": "O(n)",
      "derivation": {
        "steps": [
          "Input list occupies O(n) space in memory.",
          "In-place swaps only require temporary index variables i, j.",
          "No dynamic memory allocation or recursive call stack is incurred."
        ],
        "conclusion": "Auxiliary space is strictly O(1) in-place."
      }
    },
    "inefficiencies": [
      "Inner loop continues even if no swaps occurred, doing unnecessary work."
    ],
    "optimized_code": "def bubble_sort(arr):\n    n = len(arr)\n    for i in range(n):\n        swapped = False\n        for j in range(n - i - 1):\n            if arr[j] > arr[j + 1]:\n                arr[j], arr[j + 1] = arr[j + 1], arr[j]\n                swapped = True\n        if not swapped:\n            break\n    return arr",
    "optimized_time_complexity": {
      "notation": "O(n)",
      "best": "O(n)",
      "average": "O(n^2)",
      "worst": "O(n^2)",
      "reasoning": "Early exit flag reduces best-case execution time to O(n)."
    },
    "optimized_space_complexity": {
      "notation": "O(1)",
      "worst": "O(1)",
      "auxiliary": "O(1)",
      "reasoning": "Maintains constant in-place auxiliary space."
    },
    "optimization_explanation": [
      "Added early-termination flag to stop passes once the list is sorted."
    ],
    "already_optimal": false,
    "assumptions": [
      "Input elements support standard comparison operator (>)."
    ],
    "confidence": "high"
  }
}
```

**Response (200 OK - GroqCloud Fallback Activated):**
Returned automatically when Gemini returns a 429, 5xx, or network error.
```json
{
  "success": true,
  "analysis_id": "b2c3d4e5",
  "language": "python",
  "provider": "groq",
  "fallback_used": true,
  "fallback_reason": "gemini_http_503",
  "disclaimer": "AI-generated complexity analysis may be an estimate and should be verified, especially for complex or non-trivial code.",
  "result": {
    "summary": "Sorts a list in ascending order using the bubble sort algorithm.",
    "provider": "groq",
    "fallback_used": true,
    "fallback_reason": "gemini_http_503"
  }
}
```

---

## 6. Webhooks System

Webhooks allow external applications to receive real-time HTTP POST notifications whenever an analysis completes.

### 6.1 Register a Webhook: `POST /api/v1/webhooks`
```bash
curl -X POST https://code-optimiser-api.vercel.app/api/v1/webhooks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{
    "url": "https://webhook.site/YOUR-UUID",
    "events": ["analysis.completed"]
  }'
```
**Response (201 Created):**
```json
{
  "success": true,
  "message": "Webhook registered successfully.",
  "webhook": {
    "id": "wh_a1b2c3d4",
    "client_name": "client_demo",
    "url": "https://webhook.site/YOUR-UUID",
    "events": ["analysis.completed"],
    "secret": "whsec_0123456789abcdef0123456789abcdef0123456789abcdef",
    "created_at": "2026-11-27T09:30:00.000000+00:00"
  }
}
```
> **Security Note:** The `secret` is displayed **only once** upon creation. Store it securely to verify incoming payloads.

---

### 6.2 List Webhooks: `GET /api/v1/webhooks`
Returns all webhooks registered under the caller's API key. Secrets are masked.
```bash
curl -X GET https://code-optimiser-api.vercel.app/api/v1/webhooks \
  -H "X-API-Key: YOUR_API_KEY"
```

---

### 6.3 Delete Webhook: `DELETE /api/v1/webhooks/<id>`
```bash
curl -X DELETE https://code-optimiser-api.vercel.app/api/v1/webhooks/wh_a1b2c3d4 \
  -H "X-API-Key: YOUR_API_KEY"
```

---

### 6.4 Test Webhook Dispatch: `POST /api/v1/webhooks/test`
Dispatches a sample `webhook.test` event and returns immediate delivery metrics.
```bash
curl -X POST https://code-optimiser-api.vercel.app/api/v1/webhooks/test \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{}'
```

---

## 7. Webhook Delivery & Signature Verification

When an event fires, the backend delivers an HTTP POST request to your URL.

### 7.1 Delivery Headers
```http
POST /your-webhook-endpoint HTTP/1.1
Host: your-domain.com
Content-Type: application/json
X-Webhook-Signature: sha256=4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
X-Webhook-Event: analysis.completed
X-Webhook-Id: wh_a1b2c3d4
User-Agent: CodeOptimiser-Webhook/1.0
```

### 7.2 Webhook Payload Structure
```json
{
  "event": "analysis.completed",
  "event_id": "evt_9f8e7d6c",
  "timestamp": "2026-11-27T09:30:15.123456+00:00",
  "data": {
    "analysis_id": "a1b2c3d4",
    "language": "python",
    "time_complexity": "O(n^2)",
    "optimized_time_complexity": "O(n)",
    "provider": "gemini",
    "fallback_used": false
  }
}
```

### 7.3 Receiver Verification Code (Python)
Receivers must verify the `X-Webhook-Signature` header to ensure the payload originated from this backend and was not tampered with in transit:

```python
import hmac
import hashlib
from flask import Flask, request, abort

app = Flask(__name__)
WEBHOOK_SECRET = "whsec_YOUR_SECRET_FROM_REGISTRATION"

@app.route('/my-webhook-listener', methods=['POST'])
def handle_webhook():
    # 1. Get raw request body (must be exact bytes before any JSON decoding)
    raw_body = request.get_data()

    # 2. Get incoming signature header
    signature_header = request.headers.get('X-Webhook-Signature', '')
    if not signature_header.startswith('sha256='):
        abort(400, "Missing or invalid signature header format")

    received_sig = signature_header.split('sha256=')[1]

    # 3. Compute expected HMAC-SHA256 signature
    expected_sig = hmac.new(
        WEBHOOK_SECRET.encode('utf-8'),
        raw_body,
        hashlib.sha256
    ).hexdigest()

    # 4. Constant-time comparison
    if not hmac.compare_digest(received_sig, expected_sig):
        abort(403, "Invalid HMAC signature: payload rejected")

    # 5. Process authenticated event
    event = request.get_json()
    print(f"Received verified event: {event.get('event')} (ID: {event.get('event_id')})")
    return "OK", 200

if __name__ == '__main__':
    app.run(port=8000)
```

---

## 8. Security Controls & Protections

1. **Prompt Injection Mitigation:** User code is treated strictly as passive string data encapsulated within explicit `<code>...</code>` delimiters. Gemini instructions mandate strict data treatment.
2. **SSRF Guard:** Webhook registration permits HTTPS endpoints only (HTTP allowed for localhost during local development only). Targets resolving to private, loopback, or cloud-metadata IP addresses (e.g. `169.254.169.254`, `10.0.0.0/8`, `192.168.0.0/16`) are blocked.
3. **In-Memory Rate Limiting:** Sliding-window rate limiter enforces a default limit of 30 requests per minute per IP. Excess calls receive HTTP 429 with a standard `Retry-After` header.
4. **Security Response Headers:** Every HTTP response includes `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
5. **No Secret Leaks:** Error handlers never return stack traces, internal paths, or API keys in error payloads.
