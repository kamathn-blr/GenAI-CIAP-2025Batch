# Deployment guide — Vercel + MongoDB Atlas

## 1. Prepare MongoDB Atlas

1. Create a free MongoDB Atlas project and cluster.
2. Create a database user with a strong password.
3. Add your current public IP in Network Access for local development. Vercel serverless functions use changing outbound IPs; if your Atlas plan and deployment do not provide fixed egress, a student demo may require `0.0.0.0/0`. This allows connection attempts from any IP, so use a strong database-user password, grant that user access only to the project database, and restrict to fixed egress IPs where available. Never expose the database URI in frontend code or commit it.
4. Copy the Node.js connection string and replace username/password placeholders.
5. Use a database name such as `vaultguard`.

## 2. Prepare Gemini

1. Create a key in Google AI Studio.
2. Keep it private. Do not paste it into `public/app.js`, HTML, Git or screenshots.
3. Add it only as a server environment variable named `GEMINI_API_KEY`.
4. If not configured, the core password manager continues to work; only the AI advice feature is unavailable.

## 3. Deploy

1. Push the project to your own GitHub repository (do not commit `.env`).
2. Import that repository into Vercel.
3. Framework preset: Other. Root directory: project root.
4. Add these Vercel Environment Variables:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = your Atlas connection string
   - `JWT_SECRET` = output of `openssl rand -base64 48`
   - `COOKIE_SECURE` = `true`
   - `APP_ORIGIN` = your exact deployed origin, e.g. `https://your-project.vercel.app`
   - `GEMINI_API_KEY` = your Google AI Studio key
   - `GEMINI_MODEL` = `gemini-3.8-flash` (choose a model enabled for your Google AI Studio key)
   - `GEMINI_TIMEOUT_MS` = `12000`
5. Deploy and open `/api/health`. It should return JSON with `"status":"ok"`.
6. Register an account, create a vault, add a dummy credential, sign out, sign in and unlock. Test save/reload and backup restore.
7. Confirm Gemini advice and the security assistant work. Chat messages are sent to Gemini; use generic test questions only and never share secrets. Confirm a test webhook receives a signed `vault.updated` event. Test an API key with `/api/v1/vault`.

## 4. Vercel notes

`api/index.js` exports the Express app as a Vercel Node function. `src/app.js` connects to MongoDB on requests using a cached Mongoose connection. The frontend is served from `public/`.

If login reports `DATABASE_UNAVAILABLE`, check that `MONGODB_URI` is set correctly and that Atlas Network Access allows the request's source IP. The API returns HTTP 503 with a safe configuration hint rather than a generic 500 when MongoDB cannot be reached. For local development, the web server still starts when MongoDB is unreachable so the page can display the API error; requests retry the database connection. If Vercel reports a function/runtime or dependency issue, inspect deployment logs and verify Node runtime and environment variables. The live deployment cannot be completed by this source package alone because it requires access to your Vercel account, Atlas cluster and Gemini key.

## 5. Security before production

This is a student demonstration build. Add a durable webhook queue, stronger CSRF/origin controls for custom cross-origin deployments, account email verification, recovery policy, audit logging, security headers review, dependency scanning, monitoring and independent penetration testing before production use.
