# VaultGuard 2.0 — Full-stack Secure Password Manager

**Student:** BOOPESH RAJ K R  
**USN:** 2102508454  
**Course:** Gen AI Applications (BTIN337)  
**Project:** Secure Password Manager with Password Strength Analysis

## What this project includes

- Responsive browser frontend.
- Node.js + Express REST API.
- MongoDB persistence using Mongoose.
- Account registration and login; bcrypt password hashing; signed HttpOnly session cookie.
- Client-side AES-256-GCM vault encryption. PBKDF2-HMAC-SHA-256 with 600,000 iterations derives a non-exportable key from the separate vault master password.
- Encrypted vault backup and restore.
- Password generation and local strength/reuse analysis.
- Google Gemini API integration for security recommendations using aggregate counts only. Actual passwords, usernames, URLs and notes are not sent to Gemini.
- A Gemini security-education chatbot with bounded conversation history. The user-entered chat is sent to Gemini; saved vault entries are never attached. The UI warns users not to enter secrets.
- API key creation/revocation and an external API endpoint protected by `x-api-key`.
- Outbound `vault.updated` webhooks signed with HMAC-SHA-256.
- API reference, deployment instructions, test plan and security notes.

## Architecture and important security boundary

The account password authenticates the user to the server. The separate vault master password is used only in the browser to derive the encryption key. The browser encrypts the vault before sending it to Express. MongoDB stores only the salt, IV and ciphertext. The server does not have the vault key and cannot decrypt saved credentials.

The security-recommendations endpoint receives only three aggregate numeric values: total credential count, weak-password count and reused-password count. The chatbot separately sends the user's bounded chat transcript to Gemini, but never attaches saved vault contents. Never enter secrets in chat or add code that sends stored passwords to an AI model.

The default Gemini model is `gemini-3.8-flash`. Override `GEMINI_MODEL` if that model is not enabled for your AI Studio key. Temporary provider overloads and free-tier quota exhaustion are retried once and then shown as a clear retryable error.

This is an educational project, not an independently audited password manager. Do not store real high-value credentials until a professional security review is complete.

The strength score is a local heuristic, not a password-cracking or breach-database assessment. The chatbot is for general security education, not account recovery or incident response. Do not paste passwords, recovery codes, API keys or personal information into chat.

## Local setup (Mac)

1. Install Node.js 20 or later.
2. Extract this folder and open Terminal inside it.
3. Run `cp .env.example .env`.
4. Create a free MongoDB Atlas cluster, create a database user, allow your development IP in Network Access, and paste the connection string into `MONGODB_URI` in `.env`.
5. Generate a JWT secret with `openssl rand -base64 48` and paste it into `JWT_SECRET`.
6. Create a Gemini API key in Google AI Studio and paste it into `GEMINI_API_KEY`. The AI feature is optional; all vault features work without it.
7. Run `npm install`.
8. Run `npm run dev`.
9. Open `http://localhost:3000`.

For local development, keep `COOKIE_SECURE=false`. Never commit `.env`.

### If login reports a database error

The app needs a reachable MongoDB Atlas cluster for account creation and sign-in. Add your current public IP to Atlas **Network Access** for local testing, and verify `MONGODB_URI` in `.env`. Vercel functions do not have a fixed outbound IP on all plans; follow `docs/DEPLOYMENT.md` for the deployment network-access options. When the database is unreachable, the API returns `503 DATABASE_UNAVAILABLE` with a safe setup hint instead of a generic internal-server error. Restart `npm run dev` after changing local environment settings.

## Deployment

See `docs/DEPLOYMENT.md`. Vercel hosts the static frontend and serverless Express handler. MongoDB Atlas is the database. Configure environment variables in Vercel Project Settings. Production must use HTTPS and `COOKIE_SECURE=true`.

## API and webhook documentation

See `docs/API.md` and `docs/WEBHOOKS.md`.

## Required environment variables

See `.env.example`. The app refuses to connect without `MONGODB_URI` and signed sessions require `JWT_SECRET`.

## CIA-P alignment

The supplied CIA-P brief requires a deployed app, Gemini/Grok API integration, API endpoints, webhooks, API-key authentication and documentation. This project implements each of those. Deployment still requires the student's own MongoDB Atlas URI and Gemini key, and a final live smoke test.

## Commands

- `npm install` — install dependencies
- `npm run dev` — local development
- `npm start` — production start
- `npm run check` — syntax-check server and browser JavaScript
