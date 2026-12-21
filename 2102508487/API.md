# DocuMind API

FastAPI publishes OpenAPI at `/openapi.json` and interactive Swagger UI at `/docs`.

Authenticated routes use `Authorization: Bearer <access_token>`. Registration returns a token immediately. Tokens expire after `JWT_EXPIRE_MINUTES`; logout is stateless, so the browser discards its token. Every project, document, chat, and job lookup is scoped to the authenticated owner.

## Routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/health`, `/health/ready`, `/api/version` | Liveness, database readiness, version |
| POST | `/api/auth/register`, `/api/auth/login` | Account creation and sign in |
| POST | `/api/auth/logout`; GET `/api/auth/me` | Sign out and current profile |
| POST | `/api/demo/access` | Restricted precomputed sample project |
| POST | `/api/projects/upload` | Safe ZIP ingestion (`multipart/form-data`, field `file`) |
| POST | `/api/projects/github` | Import public GitHub repository (`{"url": "https://github.com/owner/repo"}`) |
| GET | `/api/projects`, `/api/projects/{id}` | List owned projects / inspect analysis |
| DELETE | `/api/projects/{id}` | Delete project and related documents/chats/jobs |
| POST | `/api/projects/{id}/analyze`; GET `/analysis`, `/structure` | Analysis and file tree |
| POST | `/api/projects/{id}/generate` | Generate all docs or one (`{"document_type":"overview"}`) |
| GET | `/api/projects/{id}/documents`; GET/PUT `/documents/{document_id}` | Read/edit document |
| POST | `/documents/{document_id}/regenerate`; `/documents/{document_id}/restore/{version}` | Versioned regeneration/restoration |
| POST | `/api/projects/{id}/chat`; GET `/chat/history` | Grounded chat and project history |
| GET | `/api/projects/{id}/architecture`, `/quality` | Mermaid source and objective coverage |
| GET | `/api/projects/{id}/export/{markdown\|html\|pdf}` | Download saved documentation bundle |
| GET | `/api/jobs/{job_id}` | Persistent processing job status |

Uploads and GitHub analysis currently run in a bounded synchronous request. The returned job is persisted as completed; move CPU-heavy work to a queue before increasing upload limits or public traffic. Errors use standard HTTP status codes with a safe `detail` message.
