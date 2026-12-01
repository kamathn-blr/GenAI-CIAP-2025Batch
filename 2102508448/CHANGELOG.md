# Changelog

## V2.3 — Final Production Acceptance (`fix/production-acceptance`)

### Fixed
- **Java/C++ Rejection Everywhere:** Extended `lib/source-language.js` (with string/comment stripping to avoid false positives on valid Python) to catch standalone Java and C++ snippets (`System.out.println(...)`, `import java.*`, `#include <...>`, `std::...`), wired `validatePythonSource` into `/api/v1/projects/migrate` prior to ZIP generation, and suppressed heuristic AST/dependency/quality outputs in Studio & Code Analysis when non-Python code is detected.
- **Shared XSS-Safe Markdown Rendering:** Extracted `app/components/MarkdownContent.jsx` (zero `dangerouslySetInnerHTML`, URL scheme sanitization, tables, headings, lists, and copyable fenced code blocks) and applied it uniformly across Studio Explanation, Selection Conversion popup, and AI Assistant chat.
- **Silent Failure Elimination & Playground Completeness:** Added `25s`–`28s` timeouts, explicit status checks, error alerts, and `Retry` controls across Studio actions, Console execution, Verification, Unit Tests, AI Assistant, Project Migrator, and Webhook Inspector; implemented active Playground preset hints/state for `AST Cache Hit` and `Self-Healing`; eliminated blank `Quality` tab states.
- **Sandbox Execution Reliability:** Consolidated Wandbox HTTP execution into `lib/sandbox-http.js` with `AbortSignal.any`, `1` bounded transient retry on `429/502/503/504`/network faults, and `budgetMs` enforcement in `verifyConversionBehavior` and `repairWithJavacLoop`.
- **Routes, OpenAPI & Account Privacy:** Restored `/pricing`, `/privacy`, `/terms`, `/status`, and `/api/auth/account` (`GET`/`DELETE`), added Escape handlers for overlays, updated `sitemap.js` & Landing footer links, synced `/api/v1/openapi.json` enums, and surfaced `AST Self-Healing` + honest Playground headers + mobile Command Palette view routes.
- **Dependency Security:** Updated transitive `cross-spawn` dev dependency (`7.0.6 -> 7.1.2`) in `package-lock.json`, bringing full `npm audit` to `0` vulnerabilities.

## V2.2 / P0 Security & Readiness Hardening

### Fixed
- Server actions enforce authorization and conversion cache keys are scoped to a user or anonymous guest identity.
- Password reset, API-key, session, and webhook configuration reject missing, short, and placeholder secrets.
- Webhook delivery reports no longer expose server-derived HMAC signatures. Timestamp-bound delivery validation uses an atomic Neon claim to reject stale or duplicate IDs across serverless instances.
- Outbound webhook delivery blocks unsafe schemes, private/reserved destinations, redirects, and DNS-rebinding through validated-address pinning.
- Health output reports a configured AI provider as `CONFIGURED`, not as a live connection.

### Verification
- Latest local P0 verification: 120 passing tests, ESLint passing, and webpack production build passing.
- Eight GitHub CI quality gates passed for the merged P0 pull requests.

### Storage
- Durable replay claims expire and are cleaned in bounded batches. Webhook receipt fails closed if the configured Neon store is unavailable.

## V2.0.0 (2026-11-27)

### Added
- **Forge Dark V2 Interface**: Unified Deep Navy Obsidian (`#080C14`), Forge Orange (`#F97316`), Python Cyan (`#38BDF8`), and Emerald (`#10B981`) visual system with vector Python & Java logos (`LanguageLogos.jsx`), Anvil V2 brand identity (`BrandMark.jsx`), Overview KPI sparklines (`ShowcaseViews.jsx`), and dual-pane **Semantic Verification Engine** stdout comparison table (`TranspilerStudio.jsx`).
- **Learning Studio (`LearningWorkspaceView`)**: Interactive side-by-side Python-to-Java semantic guide covering Floor Division, Null Identity, Dictionaries, Stream Comprehensions, and Exception semantics.
- **Multi-File Project Migrator**: `POST /api/v1/projects/migrate` plus frontend uploader & Maven ZIP export in `FilesWorkspaceView` (`WorkspaceViews.jsx`).
- **Static Compatibility & Analysis API**: `POST /api/v1/analyze` exposing construct compatibility, dependency mapping, code quality heuristics, and AST node counts.
- **SEO & Hardened Security**: `app/robots.js`, `app/sitemap.js`, and strict `Content-Security-Policy` headers in `next.config.mjs`.
- **100-Case Benchmark & V2 Security Suites**: `tests/benchmark-100.test.mjs` across 15 categories and `tests/api-v2-security.test.mjs`.

### Fixed
- **Spring Boot Compilation Failure (`javac`)**: Stopped Gemini and fallback paths from emitting `import org.springframework.*;` on standard Python scripts without web routes, and taught `lib/compiler-repair.js` to strip unused Spring imports when `javac` reports `package org.springframework... does not exist`.
- **11 Deterministic AST Leaks**: Fixed `deterministicAstFallback` (`lib/gemini.js`) for Python `import` statements, `var x = null;`, `is None` / `is not None`, `pass`, decorators (`@dataclass`, `@staticmethod`), `raise`, `with` context managers, negative `range` steps, single-arg lambdas, nested classes (`__init__`, `self.*`), and multi-argument `print()`.
- **OpenAPI v2 & Health Route Alignment**: Expanded `/api/v1/openapi.json` and `/api/v1/health` to report all 15 API routes cleanly.
