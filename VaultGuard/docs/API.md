# VaultGuard REST API Reference

Base URL locally: `http://localhost:3000/api`  
Production: replace with your deployed domain plus `/api`. All responses are JSON. Error format: `{ "error": "message" }`. The server sends `Cache-Control: no-store` on API responses.

## Session authentication

Session routes use a signed HttpOnly, SameSite=Strict cookie named `vg_session`. Account password is bcrypt-hashed (12 rounds). Session lifetime is 12 hours.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | No | Create account |
| POST | `/auth/login` | No | Start session |
| POST | `/auth/logout` | Cookie | Clear session |
| GET | `/auth/me` | Cookie | Current account |
| GET | `/vault` | Cookie | Read encrypted vault payload |
| PUT | `/vault` | Cookie | Replace encrypted vault payload |
| POST | `/integrations/ai/security-advice` | Cookie | Gemini advice from aggregate counts |
| POST | `/integrations/ai/chat` | Cookie | Gemini security-education chat |
| POST | `/integrations/api-keys` | Cookie | Create external API key |
| GET | `/integrations/api-keys` | Cookie | List key metadata |
| DELETE | `/integrations/api-keys/:id` | Cookie | Revoke key |
| POST | `/webhooks` | Cookie | Register webhook |
| GET | `/webhooks` | Cookie | List webhooks |
| DELETE | `/webhooks/:id` | Cookie | Delete webhook |
| GET | `/v1/vault` | API key | Read ciphertext for external integrations |
| GET | `/health` | No | Health check |

## Example: register

`POST /api/auth/register`

```json
{
  "email": "student@example.com",
  "password": "A-long-account-password-123!"
}
```

Account password minimum length is 12. Successful response: HTTP 201 and user metadata; session cookie is set. Do not reuse the vault master password as the account password.
Registration and login each have a separate per-IP limit of 10 unsuccessful requests per 15-minute window. Successful requests do not consume this quota. A `429` response includes a `Retry-After` header; wait for that period before retrying.

## Example: save encrypted vault

`PUT /api/vault`

```json
{
  "version": 1,
  "salt": "base64-salt",
  "iv": "base64-12-byte-iv",
  "ciphertext": "base64-aes-gcm-ciphertext"
}
```

The browser must encrypt the complete vault with AES-256-GCM before calling this endpoint. Server validation limits the ciphertext payload size. The server never accepts plaintext credential fields.

## Gemini endpoint

`POST /api/integrations/ai/security-advice`

```json
{ "totalCredentials": 12, "weakCount": 3, "reusedCount": 2 }
```

The endpoint sends only these aggregate counts to Gemini. It returns `advice`, `provider`, and a privacy statement. If `GEMINI_API_KEY` is missing, response is HTTP 503.

## Gemini security assistant

`POST /api/integrations/ai/chat` accepts up to 10 messages (each up to 1,000 characters) and requires the last message to be from the user:

```json
{
  "messages": [
    { "role": "user", "content": "How can I make my accounts safer?" }
  ]
}
```

Successful response: `{ "reply": "...", "provider": "Google Gemini", "privacy": "..." }`. Messages must alternate between user and assistant and end with a user message. Requests to either AI endpoint share a limit of 12 per minute per client IP. The server sends only the bounded chat transcript to Gemini; it never includes saved vault data. Chat messages are user-provided data and are sent to Google, so do not include passwords, recovery codes, API keys or personal information. If Gemini is not configured, the endpoint responds with HTTP 503. Provider model errors, quota exhaustion and timeouts return a specific JSON error code; transient 429/503 provider errors are retried once. The request times out after `GEMINI_TIMEOUT_MS` (12 seconds by default).

## API-key authentication

Create a key in the signed-in dashboard. The raw key is displayed once; the database stores its SHA-256 hash. Send it as:

```http
GET /api/v1/vault
x-api-key: vg_live_YOUR_KEY
```

Supported scope: `vault:read`. The response contains encrypted salt, IV and ciphertext only. Revoke keys from the dashboard/API. Never put API keys in frontend source code or public repositories.

## Status codes

- `200` successful read/update/action
- `201` resource created
- `400` invalid request
- `401` missing/invalid session or API key
- `403` insufficient API-key scope
- `404` unknown route/resource
- `409` duplicate account
- `429` rate limit exceeded
- `502` Gemini upstream failure
- `503` Gemini not configured
- `503` Gemini temporarily busy, over quota, invalid key or unavailable model
- `504` Gemini request timed out
- `503` database unavailable or not configured (`DATABASE_UNAVAILABLE`)
- `500` unexpected server error
