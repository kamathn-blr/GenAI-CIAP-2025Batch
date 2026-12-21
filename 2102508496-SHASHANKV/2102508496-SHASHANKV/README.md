# CodeLens

CodeLens is a modern AI-powered workspace for understanding, reviewing, and improving source code. Paste a snippet, select the language and explanation depth, and receive structured analysis with line-by-line guidance, complexity details, key concepts, and actionable improvements.

## Live application

**[Open CodeLens](https://code-lens-genai-project.vercel.app/)**

## Features

- Structured code explanations powered by Google Gemini
- Beginner, Intermediate, and Deep Dive explanation levels
- Automatic model discovery for supported providers
- Secure Demo Mode with a locked `gemini-3.1-flash-lite` model
- Bring Your Own Key (BYOK) and custom OpenAI-compatible base URL support
- Versioned API for programmatic integrations
- Optional signed webhooks for completed explanations
- Responsive workspace with customizable themes, layouts, and editor preferences

## Technology

- Next.js App Router
- React 19 and TypeScript
- Tailwind CSS 4
- Google Gemini through [`@google/genai`](https://www.npmjs.com/package/@google/genai)

## Getting started

### Prerequisites

- Node.js 20 or newer
- npm
- A Google Gemini API key for local development or production BYOK usage

### Installation

```bash
npm install
```

Create a local environment file from the example:

```powershell
Copy-Item .env.example .env.local
```

Configure `.env.local`:

```env
GEMINI_API_KEY=your-gemini-api-key
CLIENT_API_KEYS=dev-key-123
WEBHOOK_SECRET=replace-with-a-long-random-secret
```

Start the development server:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). Interactive API documentation is available at [http://localhost:3000/docs](http://localhost:3000/docs).

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes, unless every request supplies a key | Server-side fallback Gemini API key |
| `CLIENT_API_KEYS` | Required for `/api/v1/*` access | Comma-separated keys accepted through `x-api-key` |
| `WEBHOOK_SECRET` | Recommended for webhooks | Secret used to sign outbound webhook payloads |

Never commit `.env.local`, production credentials, or real API keys. `.env.example` is safe to commit.

## API overview

All versioned endpoints require the `x-api-key` header.

### `GET /api/v1/health`

Returns the service status and current timestamp.

### `POST /api/v1/explain`

Generates a structured explanation for a code snippet.

```bash
curl -X POST http://localhost:3000/api/v1/explain \
  -H "Content-Type: application/json" \
  -H "x-api-key: dev-key-123" \
  -H "x-gemini-api-key: your-gemini-key" \
  -d '{
    "code": "function add(a, b) { return a + b; }",
    "language": "JavaScript",
    "level": "Beginner",
    "model": "gemini-2.0-flash"
  }'
```

The request accepts `code`, `language`, and `level`, plus optional `model`, `apiKey`, `baseUrl`, and `webhookUrl` fields.

### `POST /api/models`

Lists available models for the configured provider. Demo Mode returns the fixed `gemini-3.1-flash-lite` model without requiring a client-provided key.

### `POST /api/v1/webhooks/test`

Sends a test event to a supplied webhook URL so delivery can be verified.

See the in-app [API documentation](http://localhost:3000/docs) for complete request and response examples.

## Webhooks

When `webhookUrl` is included in an explanation request, CodeLens sends a `POST` request after the explanation is generated. Payloads include the `code.explained` event, timestamp, completion status, and explanation data. Requests are signed with HMAC-SHA256 in the `x-codelens-signature` header using `WEBHOOK_SECRET`.

## Development commands

```bash
npm run dev      # Start the development server
npm run lint     # Run ESLint
npm run build    # Create a production build
npm start        # Serve the production build
```

## Project structure

```text
src/
├── app/          # Pages, API routes, and global styles
├── components/   # Reusable interface components
└── lib/          # Provider integrations, authentication, webhooks, and types
public/           # Static assets
```

## Deployment

CodeLens can be deployed to any platform that supports Next.js. For Vercel, import the repository, configure the environment variables, and deploy. Use production values for `CLIENT_API_KEYS` and `WEBHOOK_SECRET` before exposing the API publicly.

## License

No license has been specified for this project yet.
