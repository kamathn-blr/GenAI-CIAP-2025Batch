# BrainSync correction summary

This is a separate working copy. The uploaded/original BrainSync folder was not modified.

## Backend changes

- Removed silent Supabase-to-local-JSON fallback. In production, missing Supabase configuration prevents startup; Supabase query failures are surfaced instead of being hidden.
- Required the server-only `SUPABASE_SERVICE_ROLE_KEY` for the Express backend; the anon/publishable key is no longer accepted as a backend database credential.
- Removed the production default JWT secret and require a 32-character-or-longer `JWT_SECRET`.
- Restricted CORS to the exact `CLIENT_URL` origins configured in the environment.
- Added registration and login rate limits; added an authenticated, rate-limited AI tutor endpoint.
- Removed the Supabase Auth sign-up side effect because this application authenticates with its own bcrypt password hashes and Express JWTs.
- Fixed login behavior so an account without a stored password hash cannot authenticate with any arbitrary password.
- Removed both password-hash field variants from API profile responses.
- Restricted private group discovery/details and group workspace resources, discussions, and study sessions to members.
- Removed student email addresses from group-member profile payloads and hid invite codes from public group responses.
- Restricted resource voting and downloads to group members where resources belong to a group.
- Changed frontend resource download controls to use the authenticated API client so the JWT is sent in an Authorization header.
- Updated the Vercel API rewrite to the currently supplied Render backend URL and removed the obsolete public uploads rewrite.
- Restricted API-key exports so they do not expose other students' private groups/resources or private invite codes.
- Redacted webhook secrets from the webhook listing endpoint and added basic URL validation.
- Made webhook delivery recording await each delivery operation and added a request timeout.
- Removed public static serving of uploaded files and stopped exposing server filesystem paths in resource API responses.
- Added a database-aware health check and safer production error responses.

## Validation performed

- Backend syntax check passed for all 27 backend JavaScript files.
- Frontend JavaScript/JSX parser check passed for all 20 files.
- Local backend startup and `/api/health` smoke test passed using development-only JSON storage.
- Registration/login smoke test passed; incorrect password returned 401; profile responses contained no password-hash fields.
- Private-group authorization smoke test passed: non-members could not view private groups, list their resources, or create sessions; joining with an invite code restored member access.

These checks are not a full production integration test. No live Supabase database, Render service, Vercel deployment, or production credentials were accessed.

## Remaining deployment blocker

Resource uploads now use the private Supabase Storage bucket `brainsync-resources`; the backend uploads file buffers and streams authenticated downloads through the API. The matching corrected SQL migration creates the private bucket. This integration still requires a real Supabase upload/download smoke test after the migration and environment variables are configured.

## Required production environment variables

See `backend/.env.example` and `backend/DEPLOYMENT_NOTES.md`. Never commit real `.env` files or expose the service-role key in the frontend.
