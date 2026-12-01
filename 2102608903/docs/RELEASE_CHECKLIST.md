# Release checklist

Status: live on Vercel (`https://curio-omega-one.vercel.app`) with Supabase Auth/PostgreSQL, per-request nonce CSP, admin-only webhook trigger, and `tests/security.test.ts` regression suite. Mark items complete only with recorded evidence. Never record secrets here.

## Scope and configuration

First faculty preview gate (full authenticated checks below apply when those features are enabled):

- [ ] At least two original sample courses; catalog/search -> course -> lesson -> demo completion -> dashboard journey passes.
- [ ] Search no-results state, browser-local progress persistence/reset, mobile layout and keyboard navigation checked.
- [ ] Production build, type checks and applicable tests pass; verified live HTTPS URL has no broken primary controls.
- [ ] Feedback recorded as required-now versus later; preserve 30 November for stabilization.

- [x] Deadline confirmed: 1 December 2026; no mandated language/framework.
- [ ] Faculty rubric, exact submission time and first-review feedback recorded.
- [ ] First preview uses fictional data and clearly labels any browser-local demo state; no fake authentication or unsupported security claims.
- [ ] P0 scope implemented; deferred features documented honestly.
- [ ] Maintained compatible dependency versions and lockfile committed.
- [ ] Environment validation fails clearly when required values are missing.
- [ ] Git ignores local environment files; repository and client bundles checked for secrets.
- [ ] Preview and production use isolated data and credentials.

## Security verification

- [ ] Authentication, verification, logout and password reset tested.
- [ ] Anonymous, cross-student and cross-instructor access denied through direct requests.
- [ ] RLS, table grants and storage policies tested for each role.
- [ ] Role elevation through signup/profile updates denied; first admin provisioned securely.
- [ ] Suspended accounts denied even with an existing session.
- [ ] Drafts, quiz answer keys and private resources not exposed to unauthorized users.
- [ ] Duplicate enrollments and concurrent quiz submissions handled safely.
- [ ] Server validation, CSRF/origin controls and shared rate limits verified.
- [ ] Upload type/signature/size/path controls and private signed URLs tested.
- [ ] Security headers and CSP tested with real pages and permitted embeds.
- [ ] Privileged actions audited; logs contain no credentials or unnecessary personal data.

## Product and quality

- [ ] Instructor draft -> admin publication -> student enrollment journey passes.
- [ ] Lesson progress survives reload/login; quiz grades are calculated server-side.
- [ ] Mobile, keyboard navigation, labels and error/empty/loading states checked.
- [ ] Lint, TypeScript, relevant unit/policy/browser tests and production build pass.
- [ ] Dependency vulnerabilities reviewed; unresolved material issues documented.
- [ ] Demo content is fictional and authorized.

## Live deployment and handover

- [ ] Vercel/Supabase plan eligibility, quotas and expected costs reviewed.
- [ ] Production environment variables, HTTPS origin and exact auth redirects configured.
- [ ] Verification/recovery email delivery tested for real recipient accounts.
- [ ] Live student/instructor/admin smoke tests pass.
- [ ] Error/uptime monitoring and spend alerts configured.
- [ ] Backup availability confirmed and restore tested in isolation.
- [ ] App rollback and database recovery procedures documented.
- [ ] Privacy/contact/deletion process published for intended audience.
- [ ] College report, diagrams, screenshots, test evidence and demo prepared.

## Evidence log

| Date | Environment | Check | Result/evidence | Follow-up |
| --- | --- | --- | --- | --- |
| 2026-11-26 | Local | Planning baseline | Plan and starter configuration created; application checks not run | Implement P0 |

Implementation evidence: catalog/detail/lesson/dashboard source created on 26 November 2026. Three course-data tests pass. Browser QA, integrated build and deployment status will be recorded separately; no authenticated features are enabled.

## Preview verification — 27 November 2026

- PASS: seven course-data/progress tests, TypeScript, lint (zero warnings), production build.
- PASS: browser catalog -> course -> enrollment -> lesson completion -> dashboard; completion survived reload; reset survived reload; no-results search and clear filters worked.
- Desktop/intermediate-width layout inspected. Full mobile and keyboard audit remains pending.
- npm install reported zero known vulnerabilities; ESLint 9 emitted an end-of-support warning, so tooling upgrade remains a follow-up.
- Local preview only. Supabase accounts, cloud persistence, Vercel deployment and authenticated permission tests remain pending.


## Curio and integrations — 27 November 2026

- PASS: final production build (including TypeScript), lint and eleven automated tests.
- PASS: local HTTP catalog list/detail, CORS, missing-course 404, OPTIONS 204 and POST 405.
- PASS: browser Curio branding/layout and first-lesson five-minute filter (two matches; reset restores three).
- Webhook transport tested with mocked responses: signatures, tampering, stale timestamp, invalid configuration, HTTP failure and timeout. No external recipient has been configured or real delivery verified.
- Sender is manually invoked, one configured recipient at a time. Automatic publishing events, durable retries and multi-recipient subscriptions remain future work.

## Authenticated classroom implementation — 27 November 2026

- PASS: 18 fictional sample lessons and improved previous/next lesson controls are included in the public preview.
- PASS: scoped course helper unit tests cover a relevant course answer, an unrelated-question refusal, and unsafe/oversize input rejection. The helper retrieves only the current course text; it is not presented as a general-purpose AI service.
- PASS: local unit tests (16), lint, TypeScript, and production build pass after the Supabase classroom/faculty code and callback-cookie handling were added.
- PENDING: no persistent test user accounts exist yet. Actual registration/verification/login and UI grading journeys remain unverified.
- 27 November 2026: Curio Development Supabase project created. The initial schema ran successfully in SQL Editor and all five application tables appeared in Table Editor. Email/password and confirmation are enabled; the localhost callback URL is allowed. Local `.env` contains only the project URL and publishable key. RLS adversarial tests and account journeys still need to run.
- 27 November 2026: ran the transaction in `supabase/tests/managed_learning.sql` through the development SQL Editor. No SQL error was reported. Its checks exercised unenrolled lesson denial, role escalation, student grading denial, enrolled lesson read, faculty grading, invalid score denial, cross-faculty grade denial, and own-grade read. A follow-up count found zero fixture users and zero fixture courses, confirming rollback. Local 16 tests, lint, and typecheck passed. Direct REST checks and email/account browser journeys are still pending.
- 27 November 2026: faculty/classroom pages now expose dependent query failures and offer a sign-out path. The auth callback preserves session cookies on redirect. After these changes, 16 tests, lint, typecheck, and production build passed locally. Real account UI journeys remain pending.
- 27 November 2026: investigated login report. The existing account is email-confirmed and has a student profile, but Supabase showed no successful sign-in. The local dev server had stopped, and the browser used a different host from the configured email callback. Restarted the server, standardized the local origin on `localhost:3000`, added exact recovery redirects, and implemented password reset. The user's password was not accessed; a successful personal login still requires a user-entered credential test.
- 27 November 2026: anonymous `/classroom` and `/faculty` requests redirected to login. The login error page and recovery link returned HTTP 200. The browser showed the invalid-credentials state, and a fictional unknown-address recovery request returned the generic sent message. Signup rendered with student-only role guidance. Fixed callback role routing, cleared sessions with missing profiles, and added rate-limit feedback. Sixteen tests, lint, typecheck, and production build passed. Browser automation became unavailable before a fresh signup or successful real-login pass; verification-email delivery, recovery-link redemption, and post-login journeys remain pending.
- PENDING: no Vercel deployment or external webhook receiver is configured. Configure webhooks only after the deployed endpoint and shared secret are available.
- 27 November 2026: at the owner's request, removed the login/signup/recovery/logout routes, authenticated classroom/faculty routes and actions, Supabase runtime client/proxy, authentication dependency packages, local migration/test files, and account links from the public preview. This supersedes the earlier account implementation evidence above. The existing remote Supabase development project was not modified. The current application offers only public fictional courses and browser-local demo progress; account journeys are no longer release checks for this preview.
- Verification after removal: lint, typecheck, 14 tests and production build passed. Local HTTP returned 200 for `/` and `/dashboard`, and 404 for `/login`, `/signup`, `/classroom`, `/faculty`, `/forgot-password`, `/reset-password` and `/auth/callback`.

