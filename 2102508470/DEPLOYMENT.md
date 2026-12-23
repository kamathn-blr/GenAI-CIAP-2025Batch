# DevScribe AI — Free Alternative Hosting Guide (Render / Railway / Koyeb + Supabase)

This guide explains how to deploy **DevScribe AI** outside Vercel's Hobby limit using free-tier alternatives:
- **App Host:** [Render](https://render.com) (Free Web Service, Node runtime) — or [Railway](https://railway.app) / [Koyeb](https://www.koyeb.com)
- **Auth & PostgreSQL:** [Supabase](https://supabase.com) (Free tier)
- **Background Jobs:** [Inngest Cloud](https://app.inngest.com) (Free tier)
- **LLM Inference:** [Groq Cloud](https://console.groq.com)

---

## 1. Provision a Fresh Supabase Project (Auth + PostgreSQL)

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. In **Project Settings -> API**, copy:
   - `NEXT_PUBLIC_SUPABASE_URL` (Project URL)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`anon` public key)
   - `SUPABASE_SERVICE_ROLE_KEY` (`service_role` secret key)
3. In **Connect -> Connection String**, use the **Pooler** URLs (IPv4-compatible for Render/Railway/Koyeb):
   - **`DATABASE_URL`** (Transaction Pooler, port `6543`):
     `postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true`
   - **`DIRECT_URL`** (Session Pooler, port `5432`):
     `postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres`
   - **`CHECKPOINTER_DATABASE_URL`** (same Session Pooler, port `5432`):
     `postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres`
   > Note: Using the Session Pooler (`aws-0-...pooler.supabase.com:5432`) for `DIRECT_URL` and `CHECKPOINTER_DATABASE_URL` avoids IPv6 `ENETUNREACH` errors on IPv4-only free hosts.
4. In **Authentication -> URL Configuration**, add your deployed URL (e.g. `https://devscribe-ai.onrender.com/**`) to **Redirect URLs** and set **Site URL**.

---

## 2. Deploy on Render (Recommended Free Node Host)

1. Sign in to [Render](https://dashboard.render.com) with GitHub and click **New -> Web Service**.
2. Connect your repository (`Kumar-Anshuman05/GenAI-CIAP-2025Batch`, branch `2102508470`, or `Kumar-Anshuman05/DevScribe_AI`).
3. Configure:
   - **Runtime:** `Node`
   - **Root Directory:** `2102508470` *(leave blank if deploying from `DevScribe_AI`)*
   - **Build Command:** `npm ci && npx prisma generate && npm run build`
   - **Start Command:** `npx prisma migrate deploy && npx next start -H 0.0.0.0 -p $PORT`
   - **Health Check Path:** `/login` *(avoids hitting Groq rate limits on health probes)*
   - **Instance Type:** `Free`
4. Add all environment variables from `.env.example`:
   - `NODE_ENV=production`
   - `DATABASE_URL`, `DIRECT_URL`, `CHECKPOINTER_DATABASE_URL`
   - `DATABASE_SSL=true`, `DATABASE_SSL_REJECT_UNAUTHORIZED=true`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `GROQ_API_KEY`, `GROQ_MODEL_FAST=openai/gpt-oss-20b`, `GROQ_MODEL_REASONING=openai/gpt-oss-20b`
   - `RESEARCH_SEARCH_PROVIDER=duckduckgo`
   - `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` (from Inngest Cloud)
   - `WEBHOOK_ENCRYPTION_KEY` (generate 64 hex chars via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `NEXT_PUBLIC_APP_URL` (your live URL, e.g. `https://devscribe-ai.onrender.com`)
5. Deploy! The start command automatically runs `npx prisma migrate deploy` and starts the Next.js server.

### Alternative: Docker Deployment (Railway / Koyeb / Fly.io)
A production `Dockerfile` is included in `2102508470/Dockerfile`.
- Note that Next.js bakes `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_APP_URL` at build time, so pass them as Docker build args (or deploy with Nixpacks/Node builder where env vars are available during `npm run build`).

---

## 3. Sync Inngest Cloud

1. Open [Inngest Cloud](https://app.inngest.com) -> **Apps -> Sync New App**.
2. Enter your deployed endpoint: `https://<your-live-domain>/api/inngest`.
3. Copy `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` into your host's environment variables and redeploy.

---

## 4. Verify Live Deployment

- Open `https://<your-live-domain>/login` and create an account on `/signup`.
- Check `https://<your-live-domain>/api/v1/health` — both `database` and `groqApi` should report `"healthy"`.
