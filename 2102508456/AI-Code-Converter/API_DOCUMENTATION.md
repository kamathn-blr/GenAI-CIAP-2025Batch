# AI Code Converter - REST API Documentation v1.0

The **AI Code Converter API** provides programmatic access to bidirectional, generative AI-powered code translation between **Java** and **Python** using Google Gemini. It also exposes capabilities for code explanation, algorithmic optimization, conversion history management, external API key authentication, and HMAC-signed webhook dispatches.

---

## 1. Base URL

| Environment | Base URL |
| :--- | :--- |
| **Local Development** | `http://localhost:5000/api` |
| **Production (Vercel)** | `https://your-deployment.vercel.app/api` |

---

## 2. Authentication

External developers and automated CI/CD tools must provide an API key in either of the following HTTP headers:

```http
Authorization: Bearer acc_live_your_api_key_here
```
*or*
```http
X-API-Key: acc_live_your_api_key_here
```

### Security & Storage
- API keys are hashed with **SHA-256** and a cryptographic salt before persistence.
- Secret keys are returned in plaintext **only once** upon generation (`POST /api/auth/keys`).
- Requests missing an API key (or valid signed Web UI session cookie) receive `401 Unauthorized` (`AUTH_KEY_REQUIRED`).
- Requests with an invalid or revoked key receive `401 Unauthorized` (`AUTH_KEY_INVALID`).
- The browser Web UI authenticates via a short-lived, HMAC-SHA256 signed `HttpOnly` session cookie issued by `GET /api/auth/session` to allowlisted browser origins.

---

## 3. Endpoints Overview

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Application status, Gemini model readiness, database mode | No |
| `GET` | `/api/auth/session` | Issue signed `HttpOnly` Web UI session cookie | Allowlisted Origin |
| `POST` | `/api/convert` | Convert Java to Python or Python to Java | API Key / Web Session |
| `POST` | `/api/explain` | Educational code breakdown in plain English | API Key / Web Session |
| `POST` | `/api/optimize` | AI-suggested performance & idiomatic improvements | API Key / Web Session |
| `GET` | `/api/history` | Retrieve past conversions | API Key / Web Session |
| `DELETE` | `/api/history` | Clear conversion history | API Key / Web Session |
| `POST` | `/api/webhooks/register` | Register a webhook destination URL | API Key / Web Session |
| `GET` | `/api/webhooks` | List registered webhooks | API Key / Web Session |
| `GET` | `/api/webhooks/logs` | View recent webhook delivery results | API Key / Web Session |
| `POST` | `/api/auth/keys` | Generate a new external API key | Yes (API Key) |
| `GET` | `/api/auth/keys` | List active API keys (metadata only) | Yes (API Key) |

---

## 4. Endpoint Details

### 4.1 Health Check
**`GET /api/health`**

Returns server health, system memory, uptime, and configuration status for Gemini AI and MongoDB.

#### Response `200 OK`:
```json
{
  "success": true,
  "health": {
    "status": "healthy",
    "timestamp": "2026-11-18T12:30:00.000Z",
    "uptime": "142s",
    "version": "1.0.0",
    "services": {
      "gemini": {
        "configured": true,
        "model": "gemini-2.5-flash",
        "status": "ready"
      },
      "database": {
        "connected": false,
        "storageType": "in-memory",
        "historyItemCount": 4,
        "status": "in-memory-fallback"
      },
      "server": {
        "nodeVersion": "v25.2.1",
        "platform": "win32",
        "memoryUsageMB": 42
      }
    }
  }
}
```

---

### 4.2 Convert Code
**`POST /api/convert`**

Performs bidirectional, syntax- and semantics-preserving code translation between Java and Python.

#### Request Headers:
```http
Content-Type: application/json
Authorization: Bearer <API_KEY>   (Optional if using Web UI)
```

#### Request Body:
```json
{
  "sourceCode": "public class Adder {\n    public static int add(int a, int b) {\n        return a + b;\n    }\n    public static void main(String[] args) {\n        System.out.println(add(5, 10));\n    }\n}",
  "sourceLang": "java",
  "targetLang": "python",
  "webhookUrl": "https://webhook.site/my-endpoint"
}
```

#### Parameters:
- `sourceCode` *(string, required)*: Max 50,000 characters.
- `sourceLang` *(string, required)*: Either `"java"` or `"python"`.
- `targetLang` *(string, required)*: Opposite of `sourceLang` (`"python"` or `"java"`).
- `webhookUrl` *(string, optional)*: Custom HTTPS callback URL triggered on completion.

#### Response `200 OK`:
```json
{
  "success": true,
  "conversionId": "conv_1748281920_ab4f",
  "sourceLang": "java",
  "targetLang": "python",
  "convertedCode": "def add(a: int, b: int) -> int:\n    return a + b\n\nif __name__ == \"__main__\":\n    print(add(5, 10))",
  "modelUsed": "gemini-2.5-flash",
  "timestamp": "2026-11-18T12:30:05.123Z"
}
```

---

### 4.3 Explain Code
**`POST /api/explain`**

Generates a structured educational explanation in plain English covering:
1. High-Level Purpose
2. Step-by-Step Logic
3. Key Language Concepts
4. Big-O Time & Space Complexity

#### Request Body:
```json
{
  "code": "def fibonacci(n):\n    if n <= 1: return n\n    return fibonacci(n-1) + fibonacci(n-2)",
  "language": "python"
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "language": "python",
  "explanation": "## 1. High-Level Purpose\nThis function recursively calculates the n-th Fibonacci number...\n\n## 2. Step-by-Step Logic\n- Base case: If n <= 1, returns n.\n- Recursive case: Sums the results of fibonacci(n-1) and fibonacci(n-2)...\n\n## 3. Key Language Concepts\n- Recursion\n- Conditional expressions\n\n## 4. Time & Space Complexity\n- Time Complexity: O(2^n)\n- Space Complexity: O(n)",
  "timestamp": "2026-11-18T12:30:10.000Z"
}
```

---

### 4.4 Optimize Code
**`POST /api/optimize`**

Uses Gemini to suggest algorithmic, memory, and idiomatic improvements while strictly preserving output behavior.

#### Request Body:
```json
{
  "code": "def find_duplicates(arr):\n    dups = []\n    for i in range(len(arr)):\n        for j in range(i + 1, len(arr)):\n            if arr[i] == arr[j] and arr[i] not in dups:\n                dups.append(arr[i])\n    return dups",
  "language": "python"
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "language": "python",
  "optimizedCode": "def find_duplicates(arr):\n    seen = set()\n    duplicates = set()\n    for item in arr:\n        if item in seen:\n            duplicates.add(item)\n        else:\n            seen.add(item)\n    return list(duplicates)",
  "analysis": "### IMPROVEMENTS\n- Reduced nested O(n^2) loop to single O(n) pass using hash set lookup.\n- Avoided duplicate appends with set operations.\n\n### COMPLEXITY_COMPARISON\n- **Original Time Complexity**: O(n^2)\n- **Optimized Time Complexity**: O(n)\n- **Original Space Complexity**: O(n)\n- **Optimized Space Complexity**: O(n)",
  "timestamp": "2026-11-18T12:30:15.000Z"
}
```

---

### 4.5 Conversion History
**`GET /api/history`**
- Query Parameters: `?limit=20`
- Returns: Array of previous conversions.

**`DELETE /api/history`**
- Returns: `{ "success": true, "message": "Conversion history cleared." }`

---

### 4.6 Webhooks Management
**`POST /api/webhooks/register`**

Register a destination URL for real-time delivery when conversions complete.

#### Request Body:
```json
{
  "url": "https://api.myapp.com/webhooks/conversion",
  "secret": "my_secure_signing_secret_123",
  "eventTypes": ["conversion.completed"]
}
```

#### SSRF Destination Protection Rules:
The endpoint strictly rejects:
- `localhost`, `127.0.0.1`, `::1`, `0.0.0.0`
- Private IPv4 ranges: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`
- Cloud metadata service: `169.254.169.254`
- Non-HTTP/HTTPS protocols (`ftp://`, `file://`, etc.)

#### Webhook Delivery Format:
- **HTTP Method**: `POST`
- **Headers**:
  - `Content-Type: application/json`
  - `X-Webhook-Event: conversion.completed`
  - `X-Webhook-Signature: sha256=<HMAC_HEX_DIGEST>`
- **Payload**:
  ```json
  {
    "event": "conversion.completed",
    "timestamp": "2026-11-18T12:30:05.123Z",
    "data": {
      "conversionId": "conv_1748281920_ab4f",
      "sourceLang": "java",
      "targetLang": "python",
      "charCount": 182,
      "success": true
    }
  }
  ```

---

## 5. Standard Error Codes

All errors return JSON with HTTP status >= 400:

```json
{
  "success": false,
  "error": "Descriptive error message.",
  "code": "ERROR_CODE_IDENTIFIER"
}
```

| HTTP Status | Error Code | Description |
| :--- | :--- | :--- |
| `400` | `INVALID_INPUT` | Empty or malformed input payload |
| `400` | `MISSING_LANGUAGE` | `sourceLang` or `targetLang` missing |
| `400` | `SAME_LANGUAGE` | Cannot convert language to itself |
| `400` | `UNSUPPORTED_LANGUAGE` | Only `"java"` and `"python"` supported |
| `400` | `CODE_TOO_LARGE` | Input code exceeds 50,000 character limit |
| `401` | `AUTH_KEY_REQUIRED` | Missing API key on protected endpoint |
| `401` | `AUTH_KEY_INVALID` | Invalid, expired, or revoked API key |
| `429` | `RATE_LIMIT_EXCEEDED` | Exceeded 100 requests per 15-minute window |
| `429` | `AI_RATE_LIMIT_EXCEEDED` | Exceeded 15 AI conversions per minute |
| `503` | `GEMINI_NOT_CONFIGURED` | Server missing `GEMINI_API_KEY` |
| `500` | `INTERNAL_ERROR` | Unexpected server execution error |
