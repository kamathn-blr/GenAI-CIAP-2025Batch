# J-Forge V2 Feature Matrix

| Feature | Status | Evidence | Limitation |
|---|---|---|---|
| Python-only source gate | Verified | tree-sitter syntax regression; Java/C++/empty rejection corpus | Language detection is heuristic for ambiguous snippets |
| Deterministic conversion | Supported subset | 15-category acceptance corpus; 11 supported cases structurally valid | Dynamic Python and arbitrary libraries need manual work |
| Gemini-assisted conversion | Configuration dependent | Authorized server path and deterministic fallback tests | Requires valid `GEMINI_API_KEY`; output still needs verification |
| Java compilation/execution | External provider verified | OpenJDK live corpus and mocked failure contracts | Wandbox can rate limit or be unavailable |
| Behavioral comparison | Evidence based | Dual-runtime tests and live representative cases | Only supplied inputs/outputs are compared |
| Static AST comparison | Functional heuristic | tree-sitter/alignment tests and browser smoke | Mapping count is not compilation proof |
| Compiler repair | Functional, bounded | structured javac diagnostics and max-three-pass tests | Cannot guarantee repair success |
| Conversion Passport | Functional | compiler/provider evidence tests | Reflects only evidence available at export time |
| Accounts and history | Functional with Neon | auth, session, user-scoped query tests | Requires `DATABASE_URL` |
| Google OAuth | Optional | PKCE/state/session tests | Requires Google client credentials |
| Password reset | Optional email delivery | secret, expiry, attempt, single-use tests | Sending requires Resend variables |
| API authentication | Functional | timing-safe auth tests | Requires 32+ character `APP_API_KEY` |
| Signed webhooks | Functional with Neon | HMAC, replay concurrency, SSRF tests | Durable replay requires database availability |
| Multi-file Maven/Gradle export | Functional export | migration and archive tests | Hosted app does not execute Maven/Gradle |
| Browser UI | Core journey verified | Playwright desktop/mobile production-build suite | Full visual regression matrix is outside scope |
| Metrics | Process local | OpenMetrics tests | Serverless instances do not share in-memory counters |
