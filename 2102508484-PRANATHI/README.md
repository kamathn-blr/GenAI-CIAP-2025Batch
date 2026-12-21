# RouteSutra AI — Public Transport Route & Fare Planner

**Tagline:** Every journey has a smarter way.

RouteSutra AI is a responsive mobility-planning prototype that compares three public-transport journey strategies, estimates fares, explains trade-offs and uses Google's Gemini API to add contextual travel guidance. It also exposes authenticated REST endpoints, webhook validation/test delivery, and API documentation.

> **Accuracy note:** This is a student prototype, not a live transit feed. Route structures, stop instructions, fares and travel times are illustrative estimates. They must not be presented as official Bengaluru Metro/BMTC routes, live schedules, live availability or operator-approved fares. Confirm real travel details with the official operator.

## Features
- Premium responsive dashboard with route-planning form.
- Three options: metro-first, direct bus and mixed-mode.
- Balanced, fastest and cheapest preference sorting.
- Fare estimate multiplied by passenger count.
- Direct server-side Gemini REST API integration (no client-exposed key).
- Graceful fallback when Gemini is not configured or unavailable.
- Public app endpoint: `POST /api/plan`.
- Protected integration endpoint: `POST /api/v1/plan`.
- API-key authentication via `X-API-Key`.
- Webhook HTTPS validation and test delivery with HMAC-SHA256 signature header.
- Developer documentation at `/docs` and OpenAPI spec at `/openapi.yaml`.

## Tech stack
Next.js 14 App Router, React, TypeScript, custom CSS, Google Gemini API (`generateContent` REST endpoint), Vercel-ready Node.js route handlers.

## Run locally
1. Install Node.js 18.17+.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add your Gemini key from https://aistudio.google.com/app/apikey and set strong random secrets for `WAYORA_API_KEY` and `WEBHOOK_SECRET`.
5. Run `npm run dev` and open http://localhost:3000.

The app works in demo estimation mode without a Gemini key. Gemini adds AI-generated summary, local tips, accessibility note and route recommendation when configured.

## Environment variables
| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Optional for demo; required for Gemini | Server-side Google AI Studio API key |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-2.5-flash`; change to a model available to your key if needed |
| `WAYORA_API_KEY` | Required for protected API | Secret expected in `X-API-Key` header |
| `WEBHOOK_SECRET` | Recommended | HMAC-SHA256 webhook signature secret |

Never commit `.env.local` or expose secrets in frontend JavaScript.

## API overview
### `POST /api/plan`
Public browser endpoint. JSON body: `{ "origin": "Indiranagar", "destination": "Majestic", "preference": "balanced", "passengers": 1 }`.

### `POST /api/v1/plan`
Same plan generation, protected by `X-API-Key`.

### `POST /api/webhooks/subscribe`
Protected. Body: `{ "url": "https://your-service.example/webhook" }`. Validates HTTPS and returns a `201` validation receipt. This prototype does not persist subscriptions.

### `POST /api/webhooks/test`
Protected. Body: `{ "url": "https://your-service.example/webhook", "origin": "Indiranagar", "destination": "Majestic" }`. Sends a sample `plan.created` event. Delivery is synchronous and has an 8-second timeout. Receiver headers include `X-Wayora-Event` and `X-Wayora-Signature`.

See `/docs` and `openapi.yaml` for full examples and status codes.

## Deploy to Vercel
1. Push this folder to a GitHub repository.
2. Import the repository at https://vercel.com/new.
3. Add `GEMINI_API_KEY`, `GEMINI_MODEL`, `WAYORA_API_KEY`, and `WEBHOOK_SECRET` under Project → Settings → Environment Variables.
4. Deploy. Open the generated URL and test a route.
5. Verify protected API with cURL using the deployed URL and `X-API-Key`.

## Suggested 3-hour build/review plan
- 0:00–0:30: install, environment setup, launch app.
- 0:30–1:15: test route planner, all preferences, mobile layout and Gemini response.
- 1:15–1:50: test API authentication and webhook endpoints with cURL/Postman.
- 1:50–2:20: deploy to Vercel and configure environment variables.
- 2:20–3:00: capture screenshots, rehearse demo and prepare report/viva.

## Academic integrity / demo explanation
Explain that Gemini is called directly from a server-side route handler using the official Google Generative Language REST API. The deterministic route estimator supplies transparent prototype options; Gemini enriches them with a summary and advice. Do not claim the prototype uses live public transport operator feeds or real-time map routing.
