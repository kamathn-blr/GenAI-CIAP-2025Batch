# NutriMate AI

NutriMate AI is a Vercel serverless nutrition application with Supabase email-link authentication, RLS-protected PostgreSQL records, and Gemini-powered meal planning and chat. Existing `/api/*` routes and the static browser UI are retained.

Personal account records (profiles, preferences, saved plans, progress, chat, meal logs, shopping lists, and webhook subscriptions) use the matching PostgreSQL tables and the signed-in Supabase Auth JWT. The API key integration path remains available; its rate limits and API-client webhook registrations use the private `app_kv` table with server-only service role access.

## Local setup

1. Copy `.env.example` to `.env` and fill in the required keys from Supabase and Gemini.
2. Apply both ordered SQL files in `supabase/migrations/` in the Supabase SQL Editor (or run `supabase db push` after linking the project).
3. In Supabase Auth, enable email signups and email confirmation, allow `http://localhost:3000/**` plus the production app URL, and keep the default `{{ .ConfirmationURL }}` templates.
4. Set `APP_URL=http://localhost:3000` locally and the live Vercel origin in the Production environment. Run `npm install`, then `npm run vercel:dev` and open `http://localhost:3000`.

The app will show a clear configuration error when Supabase settings are missing. Local development can still use in-process fallback for rate limits and API-key integration records if service-role configuration is absent; do not use that fallback for real user data. Supabase Auth personal APIs require an authenticated user JWT and write directly through RLS.

## API

Browser authentication uses the HttpOnly `session` cookie containing Supabase access/refresh tokens. Existing external clients can continue using `X-API-Key`; configure SHA-256 digests in `API_KEY_HASHES`. `API_KEYS` plaintext authentication remains supported for existing integrations but should be rotated and removed.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Configuration/database readiness (no secret values) |
| POST | `/api/auth/signup` | Create Supabase Auth user and send confirmation link |
| POST | `/api/auth/callback` | Verify link session and set HttpOnly cookie |
| POST | `/api/auth/verify-otp` | Legacy verification endpoint |
| POST | `/api/auth/resend-otp` | Resend confirmation email with throttling |
| POST | `/api/auth/login` | Authenticate with Supabase Auth |
| POST | `/api/auth/forgot-password` | Request Supabase password reset link |
| POST | `/api/auth/password` | Change password from verified recovery session |
| POST | `/api/auth/reset-password` | Legacy OTP recovery endpoint |
| POST | `/api/auth/logout` | Revoke Supabase session and clear cookie |
| GET | `/api/auth/me` | Current user and saved profile |
| POST | `/api/nutrition-targets` | Calculate BMI and nutrition targets |
| POST | `/api/meal-plan` | Generate a 1–7 day Gemini meal plan |
| POST | `/api/swap-meal` | Generate an alternative meal |
| GET/POST | `/api/chat` | Read or send NutriBot messages |
| GET/POST/DELETE | `/api/progress/entries` | Read or update weight/water progress |
| GET/POST/DELETE | `/api/meal-logs` | Read, add, or delete meal-completion logs |
| GET/POST/DELETE | `/api/shopping-lists` | Read, save, or delete shopping lists |
| GET/POST | `/api/user/profile` | Read or save profile and dietary preferences |
| GET/POST/DELETE | `/api/user/saved-plans` | Read, save, or delete saved plans |
| GET/POST/DELETE | `/api/webhooks` | Manage subscriptions |
| POST | `/api/webhooks/receive` | Example HMAC signature receiver |

See [API documentation](docs/API.md), [Webhook documentation](docs/WEBHOOKS.md), and [Limitations](docs/LIMITATIONS.md).

## Testing and deployment

Run `npm test` and `npm run check`. Tests mock upstream Supabase/Gemini services; a live Supabase connection is only confirmed after database read/write checks with real credentials. Follow [Deployment](docs/DEPLOYMENT.md). No deployment or Git push was performed.
