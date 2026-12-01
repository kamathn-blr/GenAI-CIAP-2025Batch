# J-Forge V2 Testing

## Release gate commands

```bash
npm run lint
npm test
npm run build
npm run test:e2e
npm audit --omit=dev
git diff --check
git fsck --no-dangling
```

## Pre-deployment gate evidence (`fix/production-acceptance`)

- ESLint (`npm run lint`): passed, 0 errors, 0 warnings.
- Node.js unit & integration suite (`npm test`): **137 passed, 0 failed** (`tests/*.test.mjs`).
  - Covers standalone Java/C++ rejection across `convert`, `explain`, `analyze`, `run-python`, `intelligence`, and `projects/migrate` without false-rejecting Python string/comment literals.
  - Covers shared `MarkdownContent` zero-`dangerouslySetInnerHTML`, `GET`/`DELETE /api/auth/account` 401 guard, OpenAPI contract drift fixes, Wandbox HTTP `502/503` transient retry (`maxRetries = 1`), and multi-case `budgetMs` enforcement.
- Next.js 16.4.6 Turbopack production build (`npm run build`): passed, 36 routes generated (`/`, `/ast-diff`, `/login`, `/pricing`, `/privacy`, `/status`, `/terms`, API routes, `/sitemap.xml`, `/robots.txt`).
- Playwright browser suite (`npm run test:e2e`): **10 passed across Desktop Chrome & Pixel 7 Mobile Chromium, 0 failed**.
  - Tests landing/theme/navigation, `/pricing`, `/privacy`, `/terms`, `/status`, `/ast-diff`, `/login`, valid conversion without fake parity claims, standalone Java rejection + Console/Explain error + Code Analysis + Project Migrator alerts, Markdown rendering + XSS neutralization + error/retry across Studio Explain/Unit Tests/Selection/AI Assistant, all 5 Playground scenarios, Webhook error banner, Settings Account & Privacy tab, Command Palette Escape, and mobile viewport fit (`scrollWidth <= clientWidth + 2`).
- Dependency audit:
  - Full `npm audit` (dependencies + devDependencies): **0 vulnerabilities** (`cross-spawn` updated cleanly to `7.1.2` in `package-lock.json` without force-upgrading unrelated packages).
  - Production dependencies (`npm audit --omit=dev`): **0 vulnerabilities**.
- Git integrity (`git fsck --no-dangling`) and secret scan: clean; only test/doc placeholder markers present.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs nine gates: ESLint, core conversion (`tests/v2.2-openapi-ci.test.mjs`, etc.), API contracts, security/auth (`tests/security-gateway.test.mjs`), execution/repair (`tests/verify-engine.test.mjs`), migration, observability, Next.js production build, and Playwright Chromium desktop/mobile browser suite.
