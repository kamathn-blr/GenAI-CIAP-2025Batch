# Northstar University Student Support Portal

An individual project for **CIA-P, Gen AI Applications BTIN337**. This repository contains a serverless student information and support portal for a fictional university. It combines a grounded Gemini assistant, ticketing with AI triage, scoped API keys, signed webhooks and a staff console.

## Features

- Public university landing page, searchable information, campus chat with cited knowledge sources, sign-in and student ticket submission/tracking.
- Staff dashboard, ticket workflow, triage summary, AI reply drafts and a knowledge-base editor that can turn policy text into draft FAQs.
- Versioned JSON REST API with Zod validation, envelopes, request IDs, pagination and scope authorization.
- SHA-256-hashed API keys, revocation, expiry, one-time key display and per-key basic rate limiting.
- Signed outbound webhooks with delivery attempt logs and scheduled retries; timestamp, HMAC and replay checks on incoming events.
- Interactive OpenAPI documentation at `/docs` and API spec at `/api/v1/openapi.json`.

## Architecture

```mermaid
flowchart LR
  Student[Student browser] --> Web[Next.js App Router on Netlify]
  Staff[Staff browser] --> Web
  Client[External API client] --> Routes[Versioned API routes]
  Web --> Routes
  Routes --> DB[(Supabase PostgreSQL)]
  Routes --> Gemini[Google Gemini API]
  Routes --> Receiver[Webhook receiver]
  Cron[Netlify Scheduled Function] --> Retry[Webhook retry route]
  Retry --> Receiver
```

## Stack

Next.js App Router, React, TypeScript, Tailwind CSS, Prisma, PostgreSQL, Zod, `@google/genai`, bcryptjs, jose, Swagger UI and Vitest.

## Local setup

Requirements: Node.js 20+, npm, and a PostgreSQL database (local or Supabase).

1. In the `GEN-AI-PROJECt` Supabase dashboard, open **Connect** and copy the **Transaction pooler** URL for `DATABASE_URL` (port 6543) and a **Session pooler** URL for `DIRECT_URL` (port 5432). A direct connection can be used for `DIRECT_URL` when the network supports its IP version. Use the username shown for your Prisma role and URL-encode special characters in its password; don't compose the pooler host manually.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, and a demo-only `DEMO_SEED_PASSWORD` (at least 12 characters). Use your provider's pooled URL for `DATABASE_URL` and its direct URL for `DIRECT_URL`. Generate the app secrets using a password manager or a cryptographic random generator. Add the Gemini key from Google AI Studio when using AI features.
3. Run `npm install`.
4. Run `npx prisma migrate dev --name init` to create the schema and migration, then `npm run seed`.
5. Run `npm run dev`; open `http://localhost:3000`, `/chat`, `/info`, `/support`, `/admin`, and `/docs`.
6. Verify with `npm run lint`, `npm run type-check`, `npm test`, and `npm run build`.

The seed adds `admin@northstar.edu`, `maya.student@northstar.edu`, and `arjun.student@northstar.edu`, all with demo password `NorthstarDemo2026!`. These are demo-only credentials; change them before any public deployment. Seed data contains six departments, twelve undergraduate programs with indicative annual fees, 30 FAQs, housing/library/placements/scholarship entries, eight contacts, four calendar dates, and three sample tickets.

## Environment

| Name | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase transaction-pooler URL used by Prisma at runtime (`pgbouncer=true`, pool size 1) |
| `DIRECT_URL` | Yes | Supabase session-pooler or direct URL used for Prisma migrations |
| `GEMINI_API_KEY` | For AI | Server-only Google AI Studio key |
| `GEMINI_MODEL` | No | Model name; defaults to `gemini-2.5-flash` |
| `DEMO_SEED_PASSWORD` | For seed | Password hash used for the three sample users; the example file has a placeholder |
| `JWT_SECRET` | Yes | At least 32 characters for signed sessions |
| `WEBHOOK_SIGNING_FALLBACK_SECRET` | Yes | Incoming webhook signature secret (32+ chars) |
| `CRON_SECRET` | Yes | Protects `/api/cron/retry-webhooks` |
| `NEXT_PUBLIC_APP_URL` | No | Canonical deployed/local URL; defaults to `http://localhost:3000` |

`.env` and all `.env.*` files are ignored by Git; only `.env.example` is committed. Never expose the Gemini key in client code.

### Get a free Gemini API key

Use Google AI Studio, create or select a project, generate an API key, and copy it into the server-side `GEMINI_API_KEY` in `.env`. Check the current AI Studio terms, supported model availability and free-tier quotas for your region. The model is configurable with `GEMINI_MODEL`; server requests retry transient 429/5xx failures and show a friendly fallback.

## Database and seed

Prisma schema lives in `prisma/schema.prisma`; migrations are under `prisma/migrations` and applied with Prisma. `DATABASE_URL` uses Supabase transaction pooling for short-lived serverless invocations; `pgbouncer=true` disables prepared statements and `connection_limit=1` keeps each serverless instance's client pool small. `DIRECT_URL` uses a session pooler or direct connection for migrations. `npm run seed` loads the fictional university information and can be rerun safely. Keep production credentials separate from local development credentials.

## API quick start

Sign in as the demo admin, open `/admin/api-keys`, create a key with the needed scopes and copy it once. Example:

```sh
curl -H 'Authorization: Bearer ciap_live_PREFIX_SECRET' \
  'http://localhost:3000/api/v1/faqs?q=scholarship'

curl -X POST -H 'Authorization: Bearer ciap_live_PREFIX_SECRET' \
  -H 'Content-Type: application/json' \
  -d '{"question":"How can I apply for a scholarship?"}' \
  http://localhost:3000/api/v1/chat
```

API endpoint examples for chat, knowledge, college info, tickets, API keys, webhooks and health are in [docs/API.md](docs/API.md). Use `/docs` for the interactive Swagger UI and [openapi.json](openapi.json) as the OpenAPI 3.0 source. [requests.http](requests.http) contains runnable HTTP-client examples. Public chat UI uses a separate server route at `/api/chat`; versioned API routes require a session or a scoped key.

## Webhook signing examples

Outgoing signature: `X-Webhook-Signature: sha256=` plus HMAC-SHA256 of `timestamp + "." + rawBody`, using the one-time webhook secret. Preserve the raw JSON bytes when verifying. Test receiver: set `WEBHOOK_SECRET` to the subscription secret and run `node scripts/receiver.js`, then create a subscription to a reachable HTTPS URL (localhost is accepted in development). The receiver listens on port 8787.

Node verification:

```js
const crypto = require('node:crypto');
const expected = 'sha256=' + crypto.createHmac('sha256', secret)
  .update(`${timestamp}.${rawBody}`).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
```

Python verification:

```python
import hashlib, hmac
expected = "sha256=" + hmac.new(secret.encode(), (timestamp + "." + raw_body).encode(), hashlib.sha256).hexdigest()
valid = hmac.compare_digest(expected, signature)
```

## Netlify deployment

1. Connect this repository to a Netlify site and use the repository root as the base directory. Netlify detects Next.js and installs its Next.js runtime automatically. The checked-in `netlify.toml` runs `npm run build`, publishes `.next`, and proxies `/api/*` to the Render service so browser API requests reach the backend.
2. In Netlify site environment variables, add `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `WEBHOOK_SIGNING_FALLBACK_SECRET`, and `CRON_SECRET`. Set `CRON_SECRET` to the same value as Render so the scheduled function can call the protected retry route. Also add `GEMINI_API_KEY` when enabling AI features, `GEMINI_MODEL`, `DEMO_SEED_PASSWORD` if seeding, and `NEXT_PUBLIC_APP_URL` with the public Netlify URL. Give runtime secrets both **Builds** and **Functions** scopes, then trigger a new deploy after changing variables.
3. Configure the production database schema by running `npx prisma migrate deploy` from a trusted environment with `DATABASE_URL` and `DIRECT_URL` set. Run `npm run seed` only if you want the fictional demo records in that environment; replace demo passwords before opening the site.
4. After deploy, check `/api/health`, `/api/v1/health`, sign in, and verify `/docs`. The Netlify scheduled function retries pending webhook deliveries every five minutes on published deploys.
5. For a post-deploy check, set `BASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and a reachable HTTPS `WEBHOOK_URL`, then run `bash scripts/smoke.sh` from an environment with Bash, `curl`, and `jq`.

## Security notes and limitations

- Gemini and signing secrets stay server-side; API keys are shown once and only their SHA-256 secret hashes are stored.
- Ticket text, FAQ generation input and chat history are treated as untrusted data. Generated triage is schema-validated and never blocks ticket creation.
- The 60 requests/minute API-key, 30/minute public chat, and 10/minute login counters are in memory and may reset or differ between serverless instances. Use a shared managed limiter for production.
- Webhook deliveries use a five-second timeout and retry up to three attempts. Netlify's scheduled function processes pending records on published deploys; keep event handlers idempotent.
- Keyword retrieval is intentionally simple. Seed data is fictional and fees, dates, offices and policies are examples, not real university guidance.
- Seed demo passwords are public by design. Replace or remove demo users before any public deployment.
- Free-tier quotas and exact Netlify/Google/hosted database limits may change. Confirm current provider limits before a real launch.
