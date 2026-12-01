# GitMate AI — Penguin Edition

GitMate is a local-first Git assistant with optional repository-aware chat.

## Run locally

1. Install dependencies in `server` and `client` with `npm install`.
2. Copy `server/.env.example` to `server/.env` and configure `OPENROUTER_API_KEY`.
3. Start the API from `server` with `npm run dev`.
4. Start Vite from `client` with `npm run dev`, then open the URL Vite prints.

The API listens on `127.0.0.1:5000`; the default allowed browser origin is `http://localhost:5173`. Set `CORS_ORIGINS` on the backend to a comma-separated allowlist when using a different frontend origin.

## Repository connections

- **GitHub:** Connect an HTTPS `github.com/owner/repository` URL. Public repositories need no credentials. To enable private repositories, set `GITHUB_TOKEN` in the backend environment; the token is never sent to the browser or stored in the repository's remote URL.
- **Local:** Enter the absolute path of a Git repository on the machine running the backend. The backend must be able to read that directory.

Repository registrations are held in backend memory and must be reconnected after a server restart. GitHub clones are stored under `server/repositories` by default; set `REPOSITORIES_DIR` to use another dedicated location.

Before cloning, GitHub repository metadata is checked against a 500 MiB limit. The repository index skips `.git`, dependency/build/cache directories, environment and credential files, binary data, and files over 200 KiB. It indexes at most 3,000 files / 30 MiB and sends only bounded, relevant excerpts to the AI. Repository files are treated as untrusted context. GitMate suggests commands but does not execute them.

## Backend configuration

See `server/.env.example` for supported environment variables. Provider keys and GitHub tokens belong only in the backend environment.
