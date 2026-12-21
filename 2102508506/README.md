# API Documentation & Testing Assistant

GenAI (Gemini) service that, given an API spec or description:

- **generates** Markdown API documentation
- **generates** runnable HTTP test cases
- **runs** those tests against a live URL (with optional AI failure analysis)
- **reviews** API design (score + concrete issues)
- **notifies** other systems through HMAC-signed webhooks

Everything is exposed as an API-key-protected REST API with OpenAPI docs at `/api/docs`.

## Stack
Node 18+, Express, direct Gemini REST calls (no SDK), Upstash Redis (free) for persistence, Vercel hosting.

## Run locally
```bash
npm install
cp .env.example .env      # fill GEMINI_API_KEY and ADMIN_SECRET
npm run dev               # http://localhost:3000
```
Set `ALLOW_PRIVATE_TARGETS=true` locally only if you want to test against `localhost` APIs.

## Create a client API key
```bash
curl -X POST http://localhost:3000/api/v1/keys \
  -H "x-admin-secret: $ADMIN_SECRET" -H "Content-Type: application/json" \
  -d '{"name":"my-app","scopes":["docs","tests","webhooks"]}'
```
The raw key (`apk_live_…`) is returned **once**; only its SHA-256 hash is stored.

## Use it
```bash
curl -X POST http://localhost:3000/api/v1/tests/generate \
  -H "x-api-key: apk_live_xxx" -H "Content-Type: application/json" \
  -d '{"spec":"GET /posts/{id} returns a post; POST /posts creates one (title, body, userId required)","count":6}'
```

| Method | Path | Scope | Purpose |
|---|---|---|---|
| POST | `/api/v1/docs/generate` | docs | Markdown docs |
| POST | `/api/v1/tests/generate` | tests | Test cases |
| POST | `/api/v1/tests/run` | tests | Execute tests |
| POST | `/api/v1/spec/review` | docs | Design review |
| GET | `/api/v1/results/:id` | any | Stored result (24h) |
| POST/GET/DELETE | `/api/v1/webhooks[/:id]` | webhooks | Manage webhooks |
| POST | `/api/v1/webhooks/:id/test` | webhooks | Send `webhook.ping` |
| POST/GET/DELETE | `/api/v1/keys[/:id]` | admin secret | Key management |

Status codes: 200/201/204 success · 400 bad request · 401 missing/invalid key · 403 scope · 404 · 413 too large · 422 validation · 429 rate limit (`Retry-After`) · 502/504 Gemini failure.

## Webhooks
Events: `docs.generated`, `tests.generated`, `tests.completed`, `spec.reviewed`, `webhook.ping`.

Payload:
```json
{ "id": "dlv_…", "event": "tests.completed", "createdAt": "…", "data": { "id": "run_…", "total": 5, "passed": 4, "failed": 1 } }
```
Headers: `X-Webhook-Id`, `X-Webhook-Event`, `X-Webhook-Timestamp`, `X-Webhook-Signature`.

Verify (Node):
```js
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(`${ts}.${rawBody}`).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sigHeader));
```
Also reject timestamps older than ~5 minutes to prevent replay.

## Deploy to Vercel
1. Push to GitHub (never commit `.env`).
2. Import the repo in Vercel.
3. Add env vars: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ADMIN_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.
4. Deploy. Check `/health` — `storage` must say `redis`, otherwise keys vanish on cold starts.

## Security notes
- Keys stored hashed; admin and key comparison is timing-safe.
- Test runner and webhooks block private/internal IPs (SSRF guard), no redirects followed.
- User specs are fenced as untrusted data in prompts (prompt-injection mitigation, not a guarantee).
- Rate limit per key, request size limits, scoped keys.

## Known limitations
- Free Gemini tier has tight quotas; expect occasional 429s.
- Webhook delivery is single-attempt with a 5s timeout (no retry queue).
- Tests run sequentially; max 25 per run, 8s per request.
