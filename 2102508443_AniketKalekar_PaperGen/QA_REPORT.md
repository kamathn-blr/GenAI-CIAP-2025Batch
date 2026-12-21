# PaperGen QA Report

Date: 2026-11-30

Scope: Read-only review plus requested project health commands. No application source was changed. Existing user changes in the worktree were preserved. `npm install` was run and reported up to date; package manifests were already modified before this QA pass, so those pre-existing changes remain.

## Results

| Area | Test | Result | Notes |
|---|---|---|---|
| Project health | `npm install` | PASS | Up to date; no install error. |
| Project health | `npx tsc --noEmit` | PASS | Exit code 0. |
| Project health | `npm run lint` | FAIL | 3 errors: synchronous effect-triggered state updates in history, keys, and webhooks pages; no warnings. |
| Project health | `npm run build` | NOT RUN | Build started, then failed because `next/font` could not fetch Inter from Google Fonts in this environment. Compilation status is therefore unverified. |
| Project health | `.gitignore` coverage | PASS | Ignores `.env*`, `node_modules`, and `.next`. |
| Project health | Secret patterns in tracked source | PASS | No matching hardcoded `gsk_`, `sk-`, or `eyJ` token patterns found in the source/committed file scan. `.env.local` contents were not printed. |
| Project health | Environment keys | FAIL | `.env.example` omits `GROQ_API_KEY` and `GROQ_MODEL`, both used as fallback variables. Presence check only: Supabase URL/anon/service role set; `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` unset; `LLM_VISION_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL` set. Values were not read into output. |
| Project health | Client/server secret boundaries | PASS | Service role and LLM keys are referenced in server-only modules/routes and are not `NEXT_PUBLIC_` variables. Public Supabase URL/anon key are expected client-visible values. |
| Unit tests | Vitest pure logic suite | NOT RUN | Vitest is not installed and no unit test script exists. Mark validation and LaTeX helpers were statically reviewed; file limits are enforced in the UI. No test code was added because the prompt allowed adding a QA folder but asked not to modify source; this report records the missing test setup. |
| API tests | `/api/v1` status, shapes, CRUD and PDF | NOT RUN | No server listening on localhost:3000; valid API key is not available through a safe QA input channel. Existing `scripts/test-api.sh` is a smoke script, not a status/assertion suite. |
| API tests | LLM generation and analysis | NOT RUN | LLM integration key is not set under `LLM_API_KEY`; external LLM request was not attempted. |
| API tests | Webhook HMAC, retry logs, private URL rejection | FAIL (static) | URL validation only calls `new URL`; it does not restrict scheme or reject private/loopback/link-local hosts. A submitted `file://` or localhost URL can be persisted and later fetched. Live delivery was not run. |
| API tests | Rate limit 31st request | NOT RUN | Requires authenticated API calls and a running app. Static code sets a 30 request/minute in-memory limit. |
| API tests | OpenAPI and `/docs` | NOT RUN | Source declares OpenAPI 3.0.3 and documents distribution; runtime JSON and page load not checked. |
| Generation | Distribution counts, retries, legacy config, stored LaTeX | NOT RUN | No mocked generation tests exist and Vitest is unavailable. Static flow includes a single retry for an incorrect distribution; it checks requested counts but does not reject unexpected extra mark categories when the total still matches. |
| Frontend | Upload/extraction, result/history flows, mobile layout | NOT RUN | No app server/browser session or Playwright package/test setup was available. Static review only. |
| Security | Input validation / XSS | FAIL (static) | Server validates required notes and distribution counts. Mark values themselves are not checked for positive integers in `validateDistribution`. Plain text is rendered as React text; math goes through KaTeX with `throwOnError:false`. A browser XSS check was not run. |
| Security | RLS | PASS (schema review) | `supabase/pg_tables.sql` enables RLS for `pg_papers`, `pg_api_keys`, `pg_webhooks`, and `pg_webhook_logs`. Live project policy/state was not queried. |
| Security | Provider errors hidden | FAIL (static) | Several 500 paths return caught `Error.message` and/or Supabase `error.message` directly to clients, including analyze/generate and webhook routes. |
| Robustness | Unhandled rejections/console errors in normal flow | NOT RUN | Requires live browser flows. |

## Bugs found

### High

1. **Webhook SSRF validation is missing.** Files: [src/app/api/v1/webhooks/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/v1/webhooks/route.ts:44), [src/app/api/webhooks/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/webhooks/route.ts:45). Both accept any URL accepted by `new URL()` and then webhook delivery calls `fetch(url)`. Reproduction: register `http://127.0.0.1:...`, a `169.254.x.x` address, or `file://...`; static validation does not reject these. Suggested fix: allow only `http:`/`https:`, block localhost/private/link-local/reserved IPv4 and IPv6, resolve DNS and validate every resolved address, and revalidate redirects/destination at delivery time.

2. **Webhook signing secret is exposed in API responses.** Files: [src/app/api/webhooks/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/webhooks/route.ts:78), [src/app/api/v1/webhooks/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/v1/webhooks/route.ts:75). Both creation handlers select the generated `secret` and include it in the returned webhook object. The UI endpoint has no authentication; the v1 route requires an API key. Reproduction: POST a valid URL and event, then inspect `webhook.secret`. Suggested fix: omit secrets from general response payloads and provide one-time display only through an intentional authenticated flow.

### Medium

3. **Provider and database errors can be returned verbatim.** Files: [src/app/api/v1/analyze/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/v1/analyze/route.ts:26), [src/app/api/v1/papers/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/v1/papers/route.ts:50), [src/app/api/v1/webhooks/route.ts](C:/Users/anike/Desktop/QPG-V2/src/app/api/v1/webhooks/route.ts:20). Reproduction: cause a provider/Supabase failure and inspect the 500 JSON error. Suggested fix: log detailed errors server-side with a request identifier and return a stable generic error to clients.

4. **Distribution validation accepts invalid mark values.** File: [src/lib/marksValidation.ts](C:/Users/anike/Desktop/QPG-V2/src/lib/marksValidation.ts:40). The loop validates count integer/nonnegative, but does not validate that `marks` is a positive integer or an allowed value. Reproduction: submit `{marks: 0, count: 30}` for 30 marks; it can pass validation despite creating zero-mark questions. Suggested fix: validate each mark as a positive integer in the supported set before summing.

### Low

5. **Lint fails on three client pages.** Files: [src/app/history/page.tsx](C:/Users/anike/Desktop/QPG-V2/src/app/history/page.tsx:38), [src/app/keys/page.tsx](C:/Users/anike/Desktop/QPG-V2/src/app/keys/page.tsx:38), [src/app/webhooks/page.tsx](C:/Users/anike/Desktop/QPG-V2/src/app/webhooks/page.tsx:51). Running `npm run lint` reports `react-hooks/set-state-in-effect` where effect bodies immediately call async loaders that set state. Suggested fix: refactor loading state/effect pattern to satisfy the current React lint rule (or explicitly document a justified targeted suppression).

6. **Environment example is incomplete.** File: [.env.example](C:/Users/anike/Desktop/QPG-V2/.env.example). It omits `GROQ_API_KEY` and `GROQ_MODEL`, despite fallback references in `src/lib/grok.ts` and the OCR route. Suggested fix: list optional fallback variables and explain precedence without including values.

7. **The rate limit is process-local.** File: [src/lib/apiKeyAuth.ts](C:/Users/anike/Desktop/QPG-V2/src/lib/apiKeyAuth.ts:8). The in-memory map only limits requests within one server process and is reset on restart; distributed or serverless instances do not share counts. Suggested fix: use a shared atomic store if the deployment runs multiple instances.

## Before submission

- Add/run a Vitest suite for marks validation, LaTeX conversion, file limits, key auth and generation assembly.
- Run the app against a safe test Supabase project and a test API key; verify API status codes, JSON envelopes, CRUD/PDF, 31st-request throttling, webhook signature/retry/log behavior, and SSRF rejection.
- Mock the LLM for generation distribution/retry tests; separately run one integration call if credentials/network are available.
- Verify upload fixtures (txt, text PDF, docx, pptx, xlsx, image), partial extraction failures, 21-file and >50 MB behavior, XSS rendering, history compatibility, PDF text/layout, and 375px overflow in a browser.
- Query the deployed Supabase catalog/policies to confirm RLS is enabled and policy behavior matches expectations; schema file review is not live verification.
- Re-run `npm run build` with Google Fonts access or use the project’s approved local font setup.
- Address the SSRF, webhook secret exposure, raw error disclosure, and invalid mark-value findings before deployment.
