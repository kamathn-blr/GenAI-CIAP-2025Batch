# Student Feedback and Academic Issue Tracking System

Campus Voice is an individual Vercel-ready project for collecting academic issues and course feedback. It includes a responsive student interface, authenticated JSON APIs, Gemini feedback analysis, outgoing webhooks, and API documentation.

## Local setup

1. Install Node.js 20+.
2. Run `npm install` to install the Vercel CLI dependency.
3. Copy `.env.example` to `.env`. Set `EXTERNAL_API_KEYS` to a random secret at least 24 characters long. Set `GEMINI_API_KEY` from Google AI Studio to enable feedback analysis.
4. Run `npm run dev`, open the local URL Vercel CLI prints, and connect the configured API key in the app.

Never commit `.env` or put the Gemini API key in browser code. Issue submission works without Gemini, while AI analysis gives a clear setup error until configured.

## Deploy

After faculty review, push the source to the designated Git repository and import it in Vercel. Configure `EXTERNAL_API_KEYS`, `GEMINI_API_KEY`, and optional `WEBHOOK_URLS` in project environment settings, then deploy. The API reference is served at `/docs`.

## API summary

All application endpoints except `GET /api/health` require `Authorization: Bearer <API_KEY>`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health and AI configuration |
| GET | `/api/issues` | List and filter issues |
| POST | `/api/issues` | Validate/create an issue and notify webhooks |
| POST | `/api/feedback` | Analyze rating/comment using Gemini |

JSON responses use conventional statuses: 200, 201, 400, 401, 405, 502, 503. The issue webhook sends an `issue.created` event to `WEBHOOK_URLS`.

## Security and production considerations

API keys are checked server-side and Gemini credentials stay server-side. Inputs are bounded/validated, methods are restricted, and production webhooks require HTTPS. The included issue store is in-memory and for classroom demonstration only: Vercel functions are ephemeral and may not share state. A production rollout needs a managed database, per-key rate limits and rotation, webhook signatures/retries, and institution-approved data retention/privacy practices.

## One-page handwritten report guide

Use the prescribed institutional template. Suggested content: **Title:** Student Feedback and Academic Issue Tracking System (Campus Voice). **Problem:** Students need a clear channel to report academic issues and give course feedback. **Objectives:** collect feedback, track concerns, summarize themes with GenAI, enable secure integrations. **Technology:** HTML/CSS/JavaScript, Vercel serverless Node.js API, Gemini API, bearer keys, JSON webhooks. **Modules:** feedback/Gemini analysis; issue intake/list; API authentication/documentation; webhook notification. **Security:** environment variables for secrets, server-side AI calls, input validation, HTTPS deployment. **Limitation and future scope:** prototype storage is in-memory; connect a managed database, add status changes, roles, audit history, retry/sign webhooks, and approved retention. **Conclusion:** the prototype demonstrates an API-enabled GenAI application to improve academic communication.
