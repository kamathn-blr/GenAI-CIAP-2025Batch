# J-Forge V2

J-Forge is an academic Python-to-Java migration and verification studio built with Next.js 16. It combines a deterministic converter, optional Google Gemini synthesis, static compatibility analysis, real remote CPython/OpenJDK execution, compiler diagnostics, bounded repair, authenticated history, and signed webhooks.

## What is verified

- Python-only input validation rejects empty, malformed, Java, and C++ input.
- The deterministic engine covers common scripts, control flow, typed functions, recursion, collections, classes, inheritance, and exceptions. It is not a universal Python compiler.
- Compilation and runtime badges are shown only after Wandbox returns actual OpenJDK/CPython evidence.
- Static AST and heuristic mapping results are labeled separately from compilation and semantic parity.
- API keys, session secrets, and webhook secrets reject placeholders and require at least 32 characters.
- Neon stores users, history, distributed rate limits, password reset claims, and atomic webhook replay claims.

## Architecture

1. Next.js App Router serves the Studio, login, comparison page, and route handlers.
2. Tree-sitter validates Python syntax and produces Python/Java structural nodes.
3. Conversion uses Gemini when an authorized key is available, otherwise the deterministic engine runs.
4. Static Java checks and bounded repair run before delivery; they do not count as compilation.
5. Wandbox provides external CPython 3.13 and OpenJDK 21 compile/execution evidence.
6. Neon provides persistent account, history, rate-limit, reset, and webhook replay records.

See [ARCHITECTURE.md](ARCHITECTURE.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md), and [CONVERSION_SUPPORT_MATRIX.md](CONVERSION_SUPPORT_MATRIX.md).

## Local setup

```bash
npm ci
cp .env.example .env.local
npm run dev
```

### Environment variables

| Variable | Requirement | Purpose |
|---|---|---|
| `APP_API_KEY` | Required for protected REST endpoints; 32+ characters | API gateway authentication |
| `WEBHOOK_SECRET` | Required for server-signed webhook delivery; 32+ characters | HMAC signing and verification |
| `AUTH_SECRET` | Required for login sessions and password reset; 32+ characters, 64 random hex recommended | Cookie/reset HMAC |
| `DATABASE_URL` | Required for accounts, saved history, distributed rate limiting, and durable replay prevention | Neon PostgreSQL |
| `GEMINI_API_KEY` | Optional | Gemini conversion/intelligence; deterministic fallback remains available |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional pair | Google OAuth |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional pair | Password reset email delivery |
| `DEFAULT_WEBHOOK_URL` | Optional | Default external webhook receiver |

Missing mandatory credentials fail closed for the feature that requires them. Example and placeholder values are rejected.

## Commands

```bash
npm test
npm run lint
npm run build
npm run test:e2e
npm audit --audit-level=high --omit=optional --no-fund
```

The browser suite runs the production build on desktop and mobile Chromium. The CI workflow runs nine gates.

## REST example

```bash
curl -X POST http://localhost:3000/api/v1/convert \
  -H 'Content-Type: application/json' \
  -H "x-api-key: $APP_API_KEY" \
  -d '{"python_code":"def square(x: int) -> int:\\n    return x * x\\nprint(square(9))","java_version":"21"}'
```

The convert endpoint returns generated Java and static repair metadata. Use `/api/v1/verify` or the Studio's **Convert & Verify** action for actual compilation, execution, and output comparison.

## Known limits

- Wandbox is an external execution provider and can rate limit or become unavailable. J-Forge does not own a hardened multi-tenant worker service.
- Unsupported Python libraries require manual Java dependency selection and migration.
- Dynamic Python features such as `eval`, metaprogramming, native extensions, and arbitrary framework behavior are outside deterministic guarantees.
- Google OAuth and reset email are unavailable until their optional variables are configured.
- Production currently runs an older commit; deployment of this acceptance branch requires explicit owner approval.

## Authorship

Author: Aryan Negi · Gen AI Applications (BTIN337) · B.Tech CSE (AI & ML)
