<!-- CIA-P Submission Metadata -->
**Student Name:** RAHUL KUMAR  
**USN:** 2102508487  
**Subject:** Gen AI Applications (BTIN337)  
**Live Deployment (Vercel + Neon PostgreSQL):** https://gen-ai-1-tan.vercel.app  
**Project Report:** [DocuMind_AI_CIA_Report_Rahul_Kumar.pdf](./DocuMind_AI_CIA_Report_Rahul_Kumar.pdf)

---

# DocuMind AI

**Your Codebase. Understood. Documented. Connected.**

DocuMind AI turns source repositories into evidence-linked technical documentation. This repository contains a React + TypeScript web app and a FastAPI service with safe ZIP/GitHub ingestion, Python AST analysis, account isolation, document editing and history, a source-grounded assistant, Mermaid architecture, quality metrics, and Markdown/HTML/PDF export.

## Milestone checklist

- [x] Foundation: React/Vite app, FastAPI API, environment examples, health checks
- [x] Authentication: registration, login, expiring signed tokens, per-user authorization
- [x] Ingestion: safe ZIP extraction, public GitHub ZIP import, filtering and file limits
- [x] Code intelligence: Python AST, framework routes, dependencies, language/file statistics
- [x] Documentation: evidence-grounded overview/README/API/setup/architecture docs, editable versions
- [x] Assistant: source retrieval, citation metadata, optional OpenAI-compatible grounded generation
- [x] Visual analysis: Mermaid architecture and objective documentation coverage
- [x] Export: Markdown, HTML and PDF when ReportLab is installed
- [x] Deployment: Docker, Render, Vercel rewrite, CI workflow, deployment instructions
- [ ] Configure a Supabase PostgreSQL database for a hosted deployment
- [ ] Publish frontend/backend and verify the resulting public URLs

## Run locally

Requirements: Node 20+, Python 3.11+.

1. Copy `backend/.env.example` to `backend/.env` and set a long `JWT_SECRET_KEY`.
2. In a terminal: `cd backend`, create/activate a virtual environment, run `pip install -r requirements.txt`, then `uvicorn app.main:app --reload --port 8000`.
3. In another terminal: `cd frontend`, run `npm install` and `npm run dev`.
4. Open `http://localhost:5173`. The API is at `http://localhost:8000`; interactive API docs are at `/docs`.

SQLite is the default local store. To use Supabase, set `DATABASE_URL` in `backend/.env` to the Session pooler connection string from your Supabase project's **Connect** dialog. `OPENAI_API_KEY` enables generated prose and LLM answers; without it, document templates and assistant responses are built deterministically from analyzed source evidence and are labeled accordingly. Source code is never executed. GitHub import accepts only public `github.com` repository URLs. Existing SQLite data is not migrated automatically when switching databases.

## Environment

Frontend: `VITE_API_BASE_URL` (empty uses the Vite `/api` proxy). Backend: see [`backend/.env.example`](backend/.env.example). Production requires a secure JWT secret, allowed frontend origin, Supabase/PostgreSQL `DATABASE_URL`, and provider credentials as needed. Do not put server credentials in frontend variables.

## Architecture

The browser calls FastAPI using a bearer token. FastAPI authenticates each request, scopes records to the owner, stores application data in SQLite locally or Supabase PostgreSQL when configured, and runs ingestion/analysis without executing repository code. Analysis artifacts include source paths and line ranges. Generation prompts receive bounded source excerpts; retrieved repository text is untrusted. The initial processing path is synchronous and bounded for small demonstrations; move long jobs to a durable worker queue before accepting large workloads.

## Deployment

The supported hosted setup uses Vercel for the React frontend and Render for the FastAPI backend. The API needs a persistent external database; Vercel's filesystem and the Render starter filesystem are not durable application storage.

### 1. Create the database and backend

1. Create a Supabase project and save its database password. In **Connect**, select **Session pooler** and copy the connection string. Replace its password placeholder, URL-encoding reserved password characters. The session pooler uses IPv4, which works with typical Render service networking; Supabase recommends it for persistent backends that need IPv4. See the [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres).
2. In Render, create a Blueprint from this repository using `render.yaml`, or create a Python web service with **Root Directory** `backend`, **Build Command** `pip install -r requirements.txt`, and **Start Command** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
3. Set the backend environment values from [`backend/.env.production.example`](backend/.env.production.example) in Render. Render generates `JWT_SECRET_KEY` from the Blueprint; keep it secret. Set `DATABASE_URL` to the Supabase Session pooler connection string, and initially set `FRONTEND_URL` and `CORS_ORIGINS` to the Vercel domain you will create in the next step. Set `OPENAI_API_KEY` only if you want OpenAI-backed generation.
4. Wait for the service to deploy. Confirm `https://<your-api-host>/health/ready` returns `{"status":"ready","database":"postgresql"}`. Keep the API's HTTPS origin for the next step.

### 2. Deploy the frontend to Vercel

1. Import the repository into Vercel and set **Root Directory** to `frontend`.
2. Use the Vite defaults or set **Build Command** to `npm run build` and **Output Directory** to `dist`. Vercel installs from `frontend/package-lock.json`; `frontend/vercel.json` sends client-side routes to the React entry point.
3. Add the Vercel environment variable `VITE_API_BASE_URL` with the backend's public HTTPS origin, without a trailing slash (for example, `https://documind-api.onrender.com`). The names and example are in [`frontend/.env.production.example`](frontend/.env.production.example). This value is public and must not contain credentials.
4. Deploy and copy the production frontend URL. In Render, set `FRONTEND_URL` to that URL and set `CORS_ORIGINS` to the exact same origin (scheme and host only, no path), then redeploy the API. If you use a custom domain, use that domain here. Add any other required frontend origins as comma-separated entries in `CORS_ORIGINS`.
5. Redeploy the Vercel frontend after changing its environment variables. Check the frontend URL, then check the API health endpoint and try signing up. Vercel preview URLs are different origins; add a preview origin to `CORS_ORIGINS` if you need previews to call the production API.

The backend can also run elsewhere, but it must expose the FastAPI application over HTTPS, allow the frontend origin through CORS, and use Supabase or another durable PostgreSQL database. Do not set `DATABASE_URL` to SQLite for production. Do not put `DATABASE_URL`, `JWT_SECRET_KEY`, or `OPENAI_API_KEY` in Vercel or in any `VITE_*` variable. Store backend secrets only in the backend provider's secret environment settings. The checked-in `.env.production.example` files are templates; do not paste real credentials into them.

- `backend/Dockerfile`, `render.yaml`, `frontend/vercel.json` and `.github/workflows/ci.yml` are included.
- Files and analysis payloads are currently stored in the application database. Configure Supabase PostgreSQL for durable deployment. R2/Chroma adapters are intentionally not claimed as active: the first release uses source-backed retrieval and database persistence.

## Security notes

ZIP extraction rejects traversal, symlinks, oversized archives, too many entries and oversized files. Repository filtering excludes secrets, private keys, environments, dependency trees and generated artifacts. GitHub imports reject non-GitHub hosts and private-network targets. Uploads are never executed. Use HTTPS in production, rotate secrets, and configure rate limits at the edge for public deployment.

## Known limitations

- Python AST is implemented; JavaScript/TypeScript currently receive file and import-level analysis only.
- GitHub import supports public repositories and the default branch; private GitHub credentials and branch selection are not wired.
- OpenAI-compatible generation is optional; no key is shipped. Deterministic fallback text is not presented as an LLM response.
- The initial background processing path is bounded synchronous work rather than a separate durable queue.
- Code explorer previews are capped at 3,000 characters per file; full raw archives are not retained.
- Supabase PostgreSQL is supported when configured; local development defaults to SQLite.
- Mermaid preview is rendered client-side; SVG/PNG export and object storage lifecycle management need deployment integration.

## Faculty guide

Register an account, upload a ZIP or import a public GitHub URL, open its analysis workspace, generate or edit documents, ask a question in Assistant, and download the available export formats. Chat answers include source citations. The demo badge identifies deterministic fallback output when no LLM provider is configured.
