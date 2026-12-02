# Contributor Hub

Contributor Hub is an open-source contribution and hackathon tracker built as a responsive web application with Vercel serverless functions, shared Upstash Redis persistence, Gemini-powered certificate detail extraction and contribution guidance, API-key protected REST endpoints, and HMAC-SHA256 signed webhooks.

## Run locally

Copy `.env.example` to `.env`, configure your environment variables, and start the local server with Node.js:

```sh
npm run dev
```

Open `http://127.0.0.1:3000` and sign in with `APP_PASSWORD`. Both the browser workspace and external `/api/v1/*` endpoints read and write the same Upstash Redis collections.

## Environment variables

Set these in `.env` locally and in your Vercel project settings for deployment:

- `GEMINI_API_KEY` — required for Gemini suggestions; kept strictly on the server.
- `GEMINI_MODEL` — optional Gemini model ID; defaults to `gemini-3.5-flash-lite`.
- `APP_PASSWORD` — workspace sign-in passphrase (minimum 12 characters).
- `APP_SESSION_SECRET` — random secret (minimum 32 bytes) used to sign HTTP-only session cookies.
- `API_KEYS` — comma-separated keys (minimum 32 bytes each) required in `X-API-Key` for `/api/v1/*`.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` — Upstash Redis REST credentials for durable shared storage.
- `GMAIL_USER` and `GMAIL_APP_PASSWORD` — optional Gmail SMTP delivery for password reset codes. Use a Google App Password (not your regular Gmail password); Gmail delivery takes priority when both Gmail and Resend are configured.
- `RESEND_API_KEY` and `EMAIL_FROM` — optional Resend delivery alternative. Resend requires an authenticated sender domain to send to arbitrary recipients.
- `WEBHOOK_SECRET` — HMAC-SHA256 signing secret (minimum 32 bytes) for webhook signature verification.
- `WEBHOOK_TARGET_URL` — optional `http`/`https` destination to receive signed outgoing webhook events on record changes.
- `ALLOWED_ORIGINS` — optional comma-separated origins permitted for cross-origin browser API calls.

Generate strong random secrets with Node.js:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Never place secrets in frontend JavaScript or commit `.env` to Git.

For Gmail delivery, turn on 2-Step Verification on the sending Google account, create an App Password in its Google Account security settings, then set `GMAIL_USER` to that account and `GMAIL_APP_PASSWORD` to the generated 16-character value in Vercel Environment Variables. The app sends from that Gmail account. Never use your normal Google password, and never commit the App Password.

## API & Webhook Reference

See the in-app **API docs** dialog or use the endpoints below. All errors return JSON (`{ "error": "..." }`) with standard HTTP status codes (`400`, `401`, `404`, `405`, `413`, `429`, `502`, `503`).

### Health & Multi-User Auth
- `GET /api/health` — returns service status (`200`) and boolean configuration checks.
- `POST /api/auth/register` — create an account (`name`, `email`, `password` min 8 chars) stored with salted `scrypt` password hashes in Upstash Redis; sets an HTTP-only session cookie (`201`).
- `POST /api/auth/login` — verify `email` and `password` (`200`, or `401` on invalid credentials).
- `GET /api/auth/me`, `POST /api/auth/logout` — session inspection and sign-out.
- `GET /api/app/apikey`, `POST /api/app/apikey` — view or generate a personal `X-API-Key` scoped to the signed-in user's records.
- `GET /api/app/data`, `POST /api/app/{contributions|hackathons}`, `PUT` / `DELETE /api/app/{contributions|hackathons}/{id}` — authenticated user-scoped workspace CRUD.
- `POST /api/app/contributions/extract-certificate` — signed-in Gemini extraction for PDF, JPG, PNG, or WEBP certificates up to 2 MB. Clearly extracted project, contribution title, and date are saved directly to that user's workspace and returned as an item; unclear or duplicate certificates are rejected without saving. The uploaded file is sent to Gemini and not stored by Contributor Hub.
- `GET /api/app/webhooks`, `POST /api/app/webhooks/test` — authenticated webhook event log & signed self-test.

### External API (`/api/v1/*` — requires `X-API-Key` header)
- Pass either an `API_KEYS` key (optionally with `X-User-Email` to target a specific registered user; otherwise targets the primary registered workspace) or a personal key generated in Workspace Status.
- `GET /api/v1/contributions` — list contributions; supports `?q=`, `?status=`, `?type=`.
- `GET /api/v1/contributions/{id}` — retrieve a single contribution (`200` or `404`).
- `POST /api/v1/contributions` — create a contribution (`201`). Required JSON: `project`, `title`. Optional: `type` (`Pull request`, `Issue`, `Documentation`, `Other`), `status` (`Planned`, `In progress`, `Submitted`, `Merged`), `date` (`YYYY-MM-DD`), `url` (`http`/`https`).
- `PUT /api/v1/contributions/{id}` and `DELETE /api/v1/contributions/{id}` — update (`200`) or delete (`200`).
- `GET /api/v1/hackathons` — list hackathons; supports `?q=`, `?status=`.
- `GET /api/v1/hackathons/{id}` — retrieve a single hackathon (`200` or `404`).
- `POST /api/v1/hackathons` — create a hackathon (`201`). Required JSON: `name`. Optional: `date` (`YYYY-MM-DD`), `status` (`Interested`, `Registered`, `Building`, `Submitted`, `Completed`), `idea`, `url` (`http`/`https`).
- `PUT /api/v1/hackathons/{id}` and `DELETE /api/v1/hackathons/{id}` — update (`200`) or delete (`200`).
- `GET /api/v1/webhooks` — inspect recent incoming and outgoing webhook events (`200`).

### Webhooks (`POST /api/webhooks/updates`)
- Accepts JSON with a non-empty `type` string (max 100 chars) and optional `source`, `summary`, and `data` object.
- Requires `X-Webhook-Signature: sha256=<hex>` computed as HMAC-SHA256 over the raw UTF-8 request body using `WEBHOOK_SECRET`.
- Returns `202 { "received": true, "eventId": "...", "type": "...", "receivedAt": "..." }` on valid signature, or `401` on missing/invalid signature.

### GenAI Assistant (`POST /api/assistant`)
- Requires a signed-in session cookie or valid `X-API-Key`.
- Accepts `{ "prompt": "...", "context": { ... } }` (`prompt` minimum 8 chars, maximum 2,000 chars).
- Calls the Gemini API (`generateContent`) server-side and returns `200 { "suggestion": "...", "model": "...", "generatedAt": "..." }`.

## Deploy

Import this folder into Vercel, set all required environment variables in the Vercel project settings (never hardcode them), and deploy. Wait for faculty review and approval before pushing final source code to the designated course repository.
