# Five-Minute Faculty Demonstration

Live URL: https://py2java-transpiler.vercel.app

## 0:00–0:35 — Problem & Validation Guard

“J-Forge helps migrate Python programs to readable Java while keeping generation, static checks, compilation, execution, and output parity visibly separate — and strictly rejecting non-Python inputs.”

1. Open `/` and point to the six-stage pipeline and public links (`Plans`, `Status`, `Privacy`, `Terms`, `AST Explorer`).
2. Launch Studio and paste `System.out.println("hi");` -> show immediate Java detection alert, suppressed `Dependencies` mappings, and explicit `400` rejection on `Run Python` / `Explain`.

## 0:35–1:30 — Clean Python Conversion & Self-Healing Telemetry

Replace with:

```python
def factorial(n: int) -> int:
    if n <= 1:
        return 1
    return n * factorial(n - 1)

print(factorial(5))
```

Choose **Run Options → Convert Only (No Sandbox)** first. Open **Compiler** tab to show `AST Self-Healing` structural audit telemetry without claiming remote execution yet.

## 1:30–2:20 — Compilation, Sandbox Verification & Formatted Explain

1. Click **Convert & Verify** -> show CPython 3.13 + OpenJDK 21 stdout (`120`) and `Compilation successful`.
2. Click **Explain** -> show formatted Markdown headings, bold emphasis, inline code, tables, and copyable code blocks rendered in the `Explanation` drawer (and optionally in `AI Assistant` or `Convert Selection`).

## 2:20–3:00 — Code Analysis & Project Migrator

1. Open **Code Analysis** and step through `Overview`, `Dependencies`, `Quality`, and `Compatibility` (none blank).
2. Open **Projects → Migrate Project** with Python modules (`200` + Maven/Gradle ZIP) vs a Java snippet (`400` rejected cleanly).

## 3:00–3:45 — Authentication, Isolation & Privacy

Show `/login` or **Settings → Account & Privacy**: salted PBKDF2-SHA512 hashing, 12-hour signed `HttpOnly` sessions, strict two-account Neon Postgres isolation on `/api/history`, JSON export, and permanent account deletion.

## 3:45–4:30 — API Gateway, AST Cache Hit & Webhooks

Open **API Gateway**:
- Show **Scenario: 401 Invalid Key** (`HTTP 401`, no fake cache headers).
- If demonstrating **Scenario: ⚡ AST Cache Hit** or **Scenario: 🛡️ Self-Healing** with `APP_API_KEY` via cURL/Postman/Playground, show 1st `X-Cache: MISS` and 2nd warm-instance `X-Cache: HIT` (`latency_ms`) plus `X-Self-Healing-Passes` / `X-Self-Healing-Quality`.
- Explain HMAC-SHA256 timestamped signatures (`t=...,v1=...`), atomic Neon webhook replay protection (`409` on duplicate delivery ID, `401` on stale timestamp), and SSRF + DNS-pinning protections.

## 4:30–5:00 — Release Verification & Known Limits

State verified evidence: **137** passing Node tests, **10** Playwright Chromium desktop/mobile tests, ESLint clean, Next.js 16 build (`36` routes), `0` `npm audit` vulnerabilities (`cross-spawn@7.1.2`), and live verification on https://py2java-transpiler.vercel.app.

Close clearly with honest limits: supported Python 3 subset (non-trivial C-extension packages require manual migration), per-lambda in-memory AST cache warm-state scoping on serverless, external `wandbox.org` sandbox latency/quotas, and optional OAuth/email providers disabled unless credentials are set.

## Backup if an external service is unavailable

Use **Convert Only (No Sandbox)**, inspect deterministic AST output + static `Quality`/`Compatibility` checks, and state openly that external sandbox/AI execution is temporarily unavailable.
