# Supabase, Gemini, and Vercel setup

## 1. Create and configure Supabase

1. Create a Supabase project and save its database password privately.
2. Open **Project Settings → API**. Copy the Project URL, `anon` key (publishable/anon client key), and `service_role` key. Put these into server-side environment variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The service role key bypasses RLS; never put it in browser code or any `NEXT_PUBLIC_*` variable.
3. In **SQL Editor**, run these files in order from this project: `supabase/migrations/202611300001_initial_schema.sql`, then `supabase/migrations/202611300002_supabase_auth_api_integration.sql`. Wait for a successful completion after each. Migration 001 creates the required tables and RLS policies; migration 002 adds columns and safely replaces any legacy webhook signing secret column.
4. Open **Authentication → URL Configuration** and set **Site URL** to the primary application URL. Add each app origin under **Redirect URLs**, including the deployed origin (for example, `https://your-app.example.com/**`) and local development (`http://localhost:3000/**`). Set `APP_URL` per environment to that app origin; local Vercel Development should use `http://localhost:3000`. Then open **Authentication → Sign In / Providers → Email**. Enable email signups and require email confirmation. Keep the default **Confirm signup** and **Reset password** templates using `{{ .ConfirmationURL }}`. Confirmation links establish the app session; recovery links open the app's new-password form. Do not disable confirmation.
5. Open **Authentication → SMTP Settings**. Configure a verified sender, SMTP host, port, username, and password. These SMTP values belong in the Supabase dashboard; the app does not need SMTP credentials in `.env`.
6. Before deployment, use **Table Editor** to verify that the tables exist: `profiles`, `dietary_preferences`, `meal_plans`, `meal_logs`, `progress_logs`, `chat_history`, `shopping_lists`, `api_keys`, `webhook_configurations`, `webhook_logs`, `app_kv`, and `rate_limit_counters`.

## 2. Configure environment variables

Set the values in local `.env` and in Vercel's server-side environment settings:

- Required Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Set `APP_URL` to the app origin for each Vercel environment (local Development: `http://localhost:3000`).
- Required for AI planning/chat: `GEMINI_API_KEY`; `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash-lite`.
- Required for webhooks: `WEBHOOK_SECRET`.
- Optional external API integration: `API_KEY_HASHES`. Do not add new raw keys to legacy `API_KEYS`; rotate existing raw keys and replace with hashes.

Generate the webhook secret with `openssl rand -hex 32`. To hash an external API key, run `printf '%s' 'your-random-key' | shasum -a 256` and place only the digest in `API_KEY_HASHES`. Never paste secret values into chat or commit `.env`.

## 3. Configure Gemini

Create a key in [Google AI Studio](https://aistudio.google.com/app/apikey), set `GEMINI_API_KEY`, and confirm your account can use the selected model and quota. The key is used only in server-side API functions.

## 4. Verify Supabase before deployment

1. Run `npm install`, `npm test`, and `npm run check` locally.
2. Run `npm run vercel:dev` and visit `/api/health`. It should report `database: "ok"`, `supabase_auth_configured: true`, and an empty `missing_configuration` array.
3. Run `npm run verify:supabase`. It performs a temporary write/read/delete against `app_kv` and prints no secret values.
4. Create a test account, open the confirmation link, verify the app shows a success message, sign in, save a profile and meal plan, add a progress entry, and check the corresponding rows in Supabase Table Editor. Test with a second account and verify it cannot read the first account's rows.
5. If these real operations have not succeeded, do not consider Supabase connected.

## 5. Deploy to Vercel

1. Run `npx vercel login` and sign in.
2. Add the required variables above in **Vercel → Project → Settings → Environment Variables** for Preview and Production.
3. Deploy a Preview with `npx vercel`. Run the verification steps against the Preview URL.
4. Only after Preview passes, deploy with `npx vercel --prod`.

The project remains a static HTML/JavaScript site with Vercel functions; it is not a Next.js/React/TypeScript/Tailwind app. No deployment or push is performed by this setup guide.
