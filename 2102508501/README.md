# PhishGuard AI

A minimal college-project app that asks Gemini to classify a URL or message as `safe`, `suspicious`, or `phishing`. It uses plain Node.js serverless functions and static HTML—no frameworks or database.

## Setup

1. Install Node.js 18 or newer and the Vercel CLI (`npm i -g vercel`), or run it with `npx`.
2. Copy `.env.example` to `.env`.
3. Set `GEMINI_API_KEY` to a Google AI Studio Gemini API key.
4. Set `APP_API_KEYS` to one or more comma-separated client API keys. For the supplied browser demo, retain `demo-key-change-me` during iteration 1.

## Run locally

```powershell
cd C:\Code\Ciap\phishguard
Copy-Item .env.example .env
# Edit .env with real values, then:
npx vercel dev
```

Open `http://localhost:3000`. The static UI is at `/` and the API documentation is at `/docs.html`.

## Test with curl

```powershell
curl.exe -X POST http://localhost:3000/api/analyze -H "content-type: application/json" -H "x-api-key: demo-key-change-me" -d "{\"input\":\"https://example.com\"}"
curl.exe -X POST http://localhost:3000/api/webhook -H "content-type: application/json" -H "x-api-key: demo-key-change-me" -d "{\"event\":\"test.event\",\"data\":{\"hello\":\"world\"}}"
```

## Deploy to Vercel

1. Push the `phishguard` project to a GitHub repository.
2. In Vercel, choose **Add New → Project**, import that GitHub repository, and deploy it with the default settings.
3. In **Settings → Environment Variables**, add `GEMINI_API_KEY` and `APP_API_KEYS` for Production (and Preview if wanted).
4. Redeploy after adding variables. Your base URL will be `https://YOUR-PROJECT.vercel.app`.

Alternatively, from this folder run `npx vercel`, answer the prompts, and set the same environment variables in the Vercel dashboard.

## API overview

`POST /api/analyze` accepts `{ "input": "URL or text", "webhook_url": "optional URL" }` and requires `x-api-key`. It limits input to 5000 characters and returns `{ input, result }`.

`POST /api/webhook` accepts `{ "event": "string", "data": {} }` and requires `x-api-key`. See `public/docs.html` for examples and status codes.

Do not commit `.env`. The browser demo's key is intentionally visible only for iteration 1; production clients should authenticate through a server-side proxy.

## API documentation

- Browser documentation: `/docs.html`
- OpenAPI specification: `/openapi.json`
- Postman collection: `/postman_collection.json` (import this file in Postman, then set the `apiKey` collection variable)

Validate the specification with `node scripts/validate-openapi.js`.
## Website proxy

The website uses same-origin POST /api/ui-analyze, protected by an Origin/Referer check and a per-IP rate limit. External API clients and the browser extension must continue to call /api/analyze with their own x-api-key.

## Detection behavior

	ype defaults to uto and is detected from the input; responses may include 	ype_adjusted and equested_type. indings are warnings, while signals include informational trusted-domain evidence. Final scores combine rule checks and Gemini: URL 65/35, message 40/60; scores below 25 are safe, 25–59 suspicious, and 60+ phishing.

## Evidence gathering

URL analysis may return vidence (DNS, page metadata, domain age, and Safe Browsing). Checks are time-bounded; unknown evidence is never treated as a warning.
