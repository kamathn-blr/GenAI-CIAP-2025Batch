# API reference

All routes are under `/api` and use JSON request and response bodies unless a response is `204 No Content`. Send `Content-Type: application/json` with JSON requests. Errors generally use `{ "error": "code", "message": "details" }`. Browser authentication uses the HttpOnly Supabase Auth `session` cookie. Integrations can send `X-API-Key`; personal records require a verified Supabase identity. API keys identify a shared integration and do not grant access to a user's Supabase rows.

## Endpoints

| Method and path | Authentication | Success | Purpose |
|---|---|---:|---|
| `GET /api/health` | None | 200 or 503 | Service/database readiness and configuration presence (never values) |
| `POST /api/auth/signup` | None | 201 | Create account and start email verification |
| `POST /api/auth/callback` | Same-origin confirmation redirect | 200 | Validate confirmed Supabase session and set HttpOnly cookie |
| `POST /api/auth/password` | Verified Supabase session | 200 | Change password after a verified recovery link |
| `POST /api/auth/verify-otp` | None | 200 | Legacy OTP signup verification endpoint |
| `POST /api/auth/resend-otp` | None | 200 | Resend Supabase confirmation email |
| `POST /api/auth/login` | None | 200 | Sign in and establish session |
| `POST /api/auth/forgot-password` | None | 200 | Request password recovery email |
| `POST /api/auth/reset-password` | None | 200 | Verify recovery code and set new password |
| `POST /api/auth/logout` | Session | 200 | Clear session |
| `GET /api/auth/me` | Session | 200 | Return current verified user |
| `POST /api/meal-plan` | Session or API key | 201 | Generate and persist a meal plan with Gemini |
| `POST /api/swap-meal` | Session or API key | 200 | Replace a meal in a plan |
| `POST /api/nutrition-targets` | Session or API key | 200 | Calculate nutrition targets |
| `GET, POST /api/user/profile` | Session or API key | 200 | Read or save the signed-in user's profile |
| `GET, POST, DELETE /api/user/saved-plans` | Session or API key | 200, 201, 204 | List, save, or delete saved plans |
| `GET, POST, DELETE /api/progress/entries` | Session or API key | 200, 201, 204 | Read, add, or delete progress entries |
| `GET, POST, DELETE /api/meal-logs` | Session or API key | 200, 201, 204 | Read, add, or delete meal logs |
| `GET, POST, DELETE /api/shopping-lists` | Session or API key | 200, 201, 204 | Read, add, or delete shopping lists |
| `GET, POST /api/chat` | Session or API key | 200 | Read chat history or send a message to NutriBot |
| `GET, POST, DELETE /api/webhooks` | Session or API key | 200, 201, 204 | List, register, or remove webhook destinations |
| `POST /api/webhooks/receive` | HMAC signature | 200 | Demonstration receiver for signed webhook payloads |

Unsupported methods return `405` JSON and an `allowed` method list. `OPTIONS` returns `204` for CORS preflight.

## Example: meal plan

```http
POST /api/meal-plan
Content-Type: application/json
X-API-Key: <your-api-key>
```

```json
{
  "profile": {"age": 28, "sex": "female", "heightCm": 165, "weightKg": 60, "activity": "moderate", "goal": "maintain"},
  "diet": "vegetarian",
  "cuisine": "South Indian",
  "allergies": ["peanuts"],
  "days": 3
}
```

Success is `201 Created`, with `targets`, `model`, `plan`, `warnings`, and webhook delivery results. Gemini credentials stay on the server. Missing credentials or upstream failure do not produce a fabricated plan. Allergen checks are keyword based; users with severe allergies must verify every ingredient independently.

## Authentication examples

Signup accepts `{ "email": "person@example.com", "password": "...", "name": "Name" }` and returns `201` with `{ "pending_verification": true }` when Supabase requires email confirmation. The user opens Supabase's confirmation link; Supabase redirects to the configured app URL with a short-lived session in the URL fragment. The browser removes the fragment and posts the tokens to the same-origin `/api/auth/callback`. The backend verifies and rotates the refresh token, requires a confirmed email, and sets the HttpOnly session cookie. Login rejects unverified accounts and never sends a confirmation email. Duplicate signups return `409`; provider email throttling returns `429`. The OTP verification endpoint remains for compatibility. Password recovery uses `POST /api/auth/forgot-password` with `{ "email": "..." }`; the recovery link opens the app's new-password form. `POST /api/auth/password` requires `{ "newPassword": "...", "confirmPassword": "..." }` and a verified Supabase session before changing the password.

Cookies are SameSite=Lax and Secure in production. Keep Supabase email confirmation enabled. The default `{{ .ConfirmationURL }}` templates are supported for signup and password recovery; set the Supabase Auth Site URL and allowed redirect URLs to the app origins.

## API keys

Send the raw key in `X-API-Key`. Configure only SHA-256 digests in `API_KEY_HASHES` (comma-separated for multiple keys); comparisons are constant-time. Legacy plaintext `API_KEYS` remains supported for compatibility and should be removed after client rotation. Missing credentials return `401`; an invalid API key returns `403`.

```sh
printf '%s' 'replace-with-a-long-random-key' | shasum -a 256
```

An API key is an integration identity. It does not bypass Supabase row ownership or create a user session.

## Persistent data and access control

Profiles, saved plans, progress, meal logs, chat, shopping lists, and webhook configuration are stored in Supabase PostgreSQL. User-owned tables use RLS policies based on `auth.uid()`. The service role is used only by server-side code for the operations that require it; never put it in browser code. See the SQL migrations in `supabase/migrations`.

## Status codes

| Status | Meaning |
|---:|---|
| 200 | Successful read, update, or action |
| 201 | Resource created |
| 204 | Successful delete or CORS preflight; no response body |
| 400 | Invalid JSON or request fields |
| 401 | Missing session/API key or invalid authentication |
| 403 | Invalid API key, unverified account, or forbidden operation |
| 404 | Resource not found |
| 405 | Unsupported HTTP method |
| 409 | Duplicate account or conflicting resource |
| 429 | Rate limit reached |
| 500 | Unexpected server error |
| 502 | Upstream Gemini failure |
| 503 | Required service configuration unavailable |

Some route-specific errors include additional codes and details. In production, unexpected internal errors use a generic message.
