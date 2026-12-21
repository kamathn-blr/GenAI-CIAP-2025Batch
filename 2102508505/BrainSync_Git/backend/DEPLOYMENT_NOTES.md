# BrainSync backend deployment notes

## Required production environment variables

- `NODE_ENV=production`
- `CLIENT_URL` — the exact deployed frontend origin (for example, `https://your-app.vercel.app`). Multiple origins may be comma-separated.
- `JWT_SECRET` — a randomly generated secret with at least 32 characters.
- `SUPABASE_URL` — the Supabase project API URL.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only Supabase service-role/secret key. Never put this value in the frontend or commit it to Git.
- `GEMINI_API_KEY` — optional; required only for the AI tutor feature.

`SUPABASE_ANON_KEY` is deliberately not used by the Express backend. The backend uses its own student JWT authentication and requires the server-only Supabase key for database operations.

## Database behavior

- Local JSON storage is permitted only in non-production development when Supabase is not configured.
- In production, missing Supabase configuration stops startup.
- Supabase query errors are returned to the error handler; they are never silently redirected to local JSON storage.
- `GET /api/health` checks database connectivity and returns HTTP 503 when the database cannot be reached.

## File uploads

Uploads are stored in the private Supabase Storage bucket `brainsync-resources`. The backend uses its server-only service-role key to upload and download objects. The bucket must exist before resource uploads are enabled; create it using the included corrected SQL migration. Downloads are streamed through the authenticated Express API so private-group membership checks remain enforced.

## Safe rollout

1. Keep a backup of the current deployment and database.
2. Review and execute the matching SQL migration only after explicit approval.
3. Set the production environment variables in the hosting provider (not in source files).
4. Deploy to a preview/staging service first.
5. Verify registration, login, group membership, resources, downloads, discussions, sessions, API keys, and webhooks before replacing the live service.
