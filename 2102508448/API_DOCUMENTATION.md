# J-Forge V2 API

## Authentication

Protected `/api/v1/*` routes accept `x-api-key: <APP_API_KEY>` or `Authorization: Bearer <APP_API_KEY>`. The configured key must be 32+ characters. Missing server configuration returns 503; missing/invalid caller credentials return 401.

## Route catalog

| Method | Route | Purpose | Auth |
|---|---|---|---|
| POST | `/api/v1/convert` | Python-to-Java conversion and optional webhook | API key |
| POST | `/api/v1/analyze` | Compatibility, dependencies, quality, AST summary | No |
| POST | `/api/v1/ast-diff` | Python/Java structural alignment | API key |
| POST | `/api/v1/explain` | Static explanation and diagnostics | API key |
| POST | `/api/v1/import-github` | Import a public GitHub source file with host restrictions | No |
| POST | `/api/v1/intelligence` | Bounded code intelligence actions | No; server policy limits Gemini |
| POST | `/api/v1/projects/migrate` | Multi-file Maven/Gradle project generation | No |
| POST | `/api/v1/run-python` | CPython execution through Wandbox | No |
| POST | `/api/v1/run-java` | OpenJDK compilation/execution through Wandbox | No |
| POST | `/api/v1/verify` | Dual-runtime output comparison | No |
| POST | `/api/v1/repair` | Bounded compiler-driven Java repair | No |
| POST | `/api/v1/webhook-demo` | Signed demo receiver with freshness/replay checks | HMAC headers |
| POST | `/api/v1/webhook-verify` | Verify a caller-supplied or server-secret signature | No signing oracle |
| GET | `/api/v1/health` | Runtime configuration/route health metadata | No |
| GET | `/api/v1/metrics` | Process-local OpenMetrics exposition | No |
| GET | `/api/v1/openapi.json` | OpenAPI 3.1 document | No |

Authentication and history routes are documented by their resource names under `/api/auth/*` and `/api/history`.

## Conversion contract

Required body field: `python_code`. Optional fields: `java_version` (11/17/21), `webhook_url`, `gemini_api_key`, and `bypass_cache`.

Input is rejected when empty, over 25,000 characters, malformed Python, or detected as Java/C++. A 200 conversion response confirms generation plus static structure checks. It does not confirm javac, execution, or semantic parity; those results come from `/verify` or execution routes.

## Webhook contract

Deliveries use timestamp, delivery ID, and HMAC-SHA256 headers. Verification rejects malformed/stale timestamps and duplicate delivery IDs. Server-derived signatures are redacted from public reports. External targets require HTTPS, public resolved addresses, pinned DNS for the connection, no redirects, and a timeout.

## Error model

- 400 invalid JSON/input/version/language
- 401 missing or invalid credentials/signature
- 403 cross-origin or policy denial
- 413 bounded payload exceeded
- 429 rate limit
- 500 internal/provider processing error
- 503 required server configuration/storage unavailable

The canonical machine-readable schema is served at `/api/v1/openapi.json`.
