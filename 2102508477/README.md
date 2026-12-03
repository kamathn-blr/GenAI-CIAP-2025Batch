# Vaultly — Personal Document & Certificate Manager

A full-stack student project built with Node.js, Express, MongoDB (optional local demo fallback), HTML/CSS/JavaScript and the Groq API.

## Features
- Register/login with bcrypt password hashing and JWT sessions
- Upload, categorize, search, download and delete PDF, JPG, PNG, WEBP and TXT documents
- Expiry date tracking and dashboard statistics
- Groq AI Q&A for uploaded PDFs and TXT files (PDF text extraction supported)
- External API keys stored as bcrypt hashes; `X-API-Key` authentication
- Webhook registration, JSON event payloads and HMAC-SHA256 signatures
- API documentation at `/api/docs-page` and machine-readable OpenAPI JSON at `/api/docs`

## Run locally (Windows / VS Code)
1. Install Node.js LTS.
2. Open this folder in VS Code.
3. Open Terminal → New Terminal.
4. Run `npm install`.
5. Copy `.env.example` to `.env` and fill in the values you have. The app can run without MongoDB in local demo mode, but data will be held in memory and reset when the server restarts.
6. For persistent database records, create a free MongoDB Atlas cluster and put its connection string in `MONGODB_URI`.
7. Create a Groq API key and put it in `GROQ_API_KEY`. Never put this key in `public/app.js`.
8. Run `npm run dev` and open `http://localhost:5000`.

## Environment variables
- `PORT`: backend port (default 5000)
- `MONGODB_URI`: MongoDB Atlas connection string (optional for local demo)
- `JWT_SECRET`: long random secret for login tokens
- `GROQ_API_KEY`: Groq API key (required for AI feature)
- `GROQ_MODEL`: Groq model ID (default `openai/gpt-oss-20b`)
- `APP_URL`: public backend URL used in API documentation

## External API quick test
1. Register/login in the app.
2. Open API & webhooks → Generate API key and copy it immediately.
3. Call `GET /api/v1/documents` with header `X-API-Key: YOUR_KEY`.

Example:
```bash
curl -H "X-API-Key: YOUR_KEY" http://localhost:5000/api/v1/documents
```

## Deployment notes
The app is served as one Express service. Deploy the Node project to a persistent Node host (for example Render) and configure all environment variables there. Add a MongoDB Atlas database for persistent records. **Important:** this starter stores uploaded binary files in the server's `uploads/` directory. A free cloud instance may have an ephemeral filesystem; before using real personal documents in production, attach persistent disk storage or change the file storage layer to a private object-storage service. Set `APP_URL` to the deployed backend URL and use HTTPS. Vercel is suitable for a frontend-only deployment, but this Express server and disk upload approach need adaptation for Vercel Functions.

## Security / limitations
- Demo mode is not persistent. Do not use it for real personal records.
- Upload limit is 10 MB; only PDF, PNG, JPG, WEBP and TXT are accepted.
- PDF and TXT text can be passed to Groq. Image OCR and DOCX parsing are not included in this starter.
- Use HTTPS, a strong `JWT_SECRET`, private persistent storage, backups, and appropriate privacy/retention controls before production use.

## Security hardening added
- Helmet security headers; restrictive CORS allowlist (`ALLOWED_ORIGINS`).
- General request limiting and tighter login/register and AI limits.
- Production startup refuses a missing/short JWT secret.
- Upload content-signature checks for PDF/PNG/JPEG/WEBP and basic text-file validation.
- Webhook registration and delivery require HTTPS and reject DNS resolutions to private/local IPs.
- Login token uses `sessionStorage` instead of persistent `localStorage` (still vulnerable to XSS; avoid untrusted scripts).

## Run in VS Code (Windows)
1. Extract ZIP, open folder `personal-document-manager` in VS Code.
2. Install Node.js 18+ if needed. Open Terminal > New Terminal.
3. Run `npm install`.
4. Copy `.env.example` to `.env`; keep the development JWT secret for local development only. Add MongoDB and Groq credentials if desired. For local demo without MongoDB, it uses in-memory data (data is lost on restart).
5. Run `npm run dev`.
6. Visit `http://localhost:5000`.

Before deployment, set `NODE_ENV=production`, a random JWT secret (32+ characters), `ALLOWED_ORIGINS` to your deployed frontend origin(s), and `APP_URL` to the public app URL. Use HTTPS and persistent storage; the app currently stores uploaded files on the local disk, so hosting must support persistent disk or file storage must be migrated.

## Manual QA checklist
- Register, sign in, sign out, and sign in again.
- Try repeated login attempts; confirm throttling eventually blocks requests.
- Upload a valid PDF/image/text file; confirm it appears, downloads and deletes.
- Try an extension/MIME mismatch file; expect a rejection.
- Try calling document APIs without authentication; expect 401.
- Generate an API key and use it on `/api/v1/documents`.
- Register a webhook only with a public HTTPS URL; localhost/private URLs should be rejected.
- Ask Groq only with a configured key. Avoid uploading sensitive real documents during testing.
