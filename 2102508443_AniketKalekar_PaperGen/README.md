# PaperGen

PaperGen turns study notes into structured question papers using an OpenAI-compatible LLM provider, Supabase, and jsPDF.

## Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project
- An API key and model name for an OpenAI-compatible provider (Groq by default)

## Local setup

1. Install dependencies with `npm ci` (or `npm install`).
2. Copy `.env.example` to `.env.local` and fill in the required values below.
3. Run `supabase/pg_tables.sql` in the Supabase SQL editor.
4. Run `npm run dev` and open `http://localhost:3000`.

## Environment variables

Required for the application:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only; never prefix this with `NEXT_PUBLIC_`)
- `LLM_API_KEY` or `GROQ_API_KEY`
- `LLM_MODEL` or `GROQ_MODEL`
- `ADMIN_PASSCODE` for the API key and webhook administration endpoints

Optional:

- `LLM_BASE_URL` (defaults to Groq's OpenAI-compatible API)
- `LLM_VISION_MODEL` (used for image and scanned-PDF OCR; can be auto-discovered)

Set the same variables in Vercel under **Project Settings → Environment Variables** for each environment you deploy. Keep all service role and provider keys server-only. Redeploy after changing environment variables.

## Checks

```sh
npm run lint
npx tsc --noEmit
npm test
npm run build
```

## Features

- Generate question papers from pasted notes or supported uploaded files.
- View papers in history and export formatted PDFs.
- Manage API keys and webhooks through the developer pages.
- Use the versioned REST API documented at `/docs`; its OpenAPI document is at `/api/v1/openapi.json`.

## API usage

All `/api/v1/*` endpoints require an `x-api-key` header. For example:

```sh
curl -X POST http://localhost:3000/api/v1/papers \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: pgk_live_your_key' \
  -d '{"notes":"Photosynthesis converts light energy into chemical energy.","config":{"totalMarks":30,"difficulty":"medium","distribution":[{"marks":3,"count":5},{"marks":5,"count":3}]}}'
```

## Deploying to Vercel

Import the GitHub repository into Vercel, use the detected Next.js framework settings, add the required environment variables, and deploy. Vercel will use `npm run build`. The repository includes `package-lock.json` for reproducible installs.
