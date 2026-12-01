# J-Forge V2 Architecture

## Runtime boundaries

```text
Browser
  -> Next.js pages and Server Actions
  -> API route handlers
       -> input/auth/rate-limit guards
       -> tree-sitter syntax + compatibility analysis
       -> Gemini (optional) or deterministic conversion
       -> static Java checks and bounded repair
       -> Wandbox CPython/OpenJDK (external execution evidence)
       -> Neon PostgreSQL (users, history, rate limits, reset/replay claims)
       -> HTTPS webhook receiver (DNS-pinned, HMAC-signed)
```

## Main modules

- `app/page.jsx`: client workspace orchestration, drafts, view routing, and evidence state.
- `app/actions.js`: origin/session checks, guest quotas, user-scoped cache keys, conversion and webhook actions.
- `app/api/**`: authentication, history, conversion, analysis, execution, verification, repair, metrics, OpenAPI, and webhook routes.
- `lib/gemini.js`: optional Gemini synthesis and deterministic fallback.
- `lib/ast-parser.js`: tree-sitter Python/Java parsing and Python syntax validation.
- `lib/self-healing.js`: static Java structure checks and heuristic repair. These are not javac results.
- `lib/java-sandbox.js`, `lib/python-sandbox.js`: bounded clients for external Wandbox execution.
- `lib/verification.js`: classifies compilation, execution, and stdout parity from returned provider evidence.
- `lib/db.js`: Neon schema and user-scoped/persistent atomic operations.
- `lib/security.js`, `lib/webhook.js`, `lib/session.js`: source validation, SSRF controls, HMAC, replay protection, and signed sessions.

## Evidence states

1. **Syntax validated**: tree-sitter accepted Python input.
2. **Static Java check passed**: braces/import/class heuristics passed.
3. **Compiled**: OpenJDK provider returned a successful compilation/process status.
4. **Executed**: runtime returned exit code 0.
5. **Behavioral match**: executed Python and Java stdout matched for supplied test cases.

No earlier state implies a later state.

## Persistence and isolation

- History queries bind every mutation to the signed session user ID.
- Guest drafts use a guest namespace; authenticated drafts use a user namespace and are cleared on account change/logout.
- Conversion cache keys include owner scope.
- Webhook replay claims use a PostgreSQL primary key and `ON CONFLICT DO NOTHING` for atomic cross-instance exclusion.

## External limitations

Wandbox and Gemini are external services. Timeouts and controlled failure states are part of the contract. The exported Maven/Gradle projects are generated artifacts; Vercel does not run Maven builds. The deterministic converter supports a documented subset and cannot preserve every dynamic Python behavior.
