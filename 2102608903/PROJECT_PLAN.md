# Online Learning and Course Management System

Planning baseline: 26 November 2026. Status: public first-preview source implemented; account features removed on 27 November; not deployed. Supabase remains a possible future integration, not a current application dependency.

## 1. Objective and assumptions

Build a responsive platform where instructors publish structured courses, students enroll and learn, and an administrator manages access and publication. Deliver a reliable college demonstration first, then grow into a public service.

Confirmed deadline: 1 December 2026 (Asia/Kolkata; submission time not yet specified). The college imposes no language/framework restriction. Deliver a basic working website for faculty review first, then iterate on specific feedback. Confirmed stack: Next.js App Router, TypeScript, Tailwind CSS and Supabase, deployed on Vercel. Rust is excluded from the initial implementation. Assumptions: English interface and free enrollment. All project work stays in this folder.

### First faculty review: smaller than the full MVP below

Build home/catalog, course detail with curriculum, a lesson viewer, and a student dashboard with a working enroll/complete-lesson demonstration using fictional content. Include search/filter and responsive layouts. If this preview uses browser-local progress, label it clearly as a demo: it is neither an authenticated account nor secure enrollment. Do not collect passwords or real student data in a prototype. Show planned instructor/admin capabilities as an explicit roadmap rather than fake working buttons.

Deploy this reviewable slice early. Reconsider real login, enrollment and database-backed progress after faculty review, subject to faculty priorities and successful security checks. The full P0 table is the functional MVP backlog, not a promise that every feature will be finished by 1 December. Authenticated/private features must meet their security requirements before becoming available.

### Engineering and design agreement

Before each feature, define its behavior and acceptance criteria, consider likely failure cases, and choose the simplest maintainable design. Implement a small slice, verify relevant behavior, fix findings, then review. Stop when acceptance criteria and applicable checks pass with no known blocking issue; do not claim mathematical perfection or zero vulnerabilities.

Keep code concise and readable: avoid speculative abstractions, duplicated logic, unused dependencies and comments that merely repeat code. Do not remove authorization, validation or useful error handling to reduce line count. Prefer clear names and straightforward control flow over compressed one-liners.

Design around the learning workflow: readable lesson content, clear curriculum navigation, restrained colors, deliberate typography and spacing. Avoid generic marketing filler, fabricated statistics/testimonials, excessive gradients and decorative dashboards. Judge the result by usability and visual review, not claims that its authorship is undetectable. Give direct, evidence-based feedback and challenge incorrect assumptions.

Later authenticated MVP success means a new student can register, verify their email, enroll in a published course, complete lessons, take a quiz, and return to saved progress. An instructor can create a draft and submit it for publication; an administrator can approve it. Unauthorized users must fail when attempting the same operations directly through APIs or the database. First-preview success is defined in PROJECT_GOALS.md.

## 2. Authenticated MVP backlog (after the first preview)

| Priority | Features | Release criterion |
| --- | --- | --- |
| P0: essential | Email/password registration, verification, login, logout, password reset | Real sessions; protected data cannot be read after logout |
| P0 | Student, instructor, administrator roles | Server and database enforce permissions; registration always creates a student |
| P0 | Published catalog, course detail, search, category filter, pagination | Public visitors see only published metadata and explicit preview lessons |
| P0 | Free enrollment, student dashboard, lesson reader, progress | Enrollment is unique; progress persists across devices |
| P0 | Instructor course/module/lesson editor; draft and publication workflow | Only owner can edit; admin approves publication |
| P0 | Text lessons, approved video links, PDF resources | Enrolled learners can access protected resources |
| P0 | Basic multiple-choice quiz and results | Server grades answers; correct answers are not exposed before submission |
| P0 | Admin user/course management and basic counts | Privileged changes are audited; suspended users lose access |
| P0 | Responsive UI, accessible forms, loading/empty/error states | Core workflows work on phone and desktop with keyboard navigation |
| P1: after stable MVP | Assignments, feedback, reviews, downloadable certificates, CSV reports | Add independently after launch checks pass |
| P2: growth | Payments, subscriptions, discussions, notifications, live classes, advanced analytics, AI assistance | Separate designs, budgets and security review |

If the deadline is shorter, reduce quiz/editor sophistication and seed demo content. Keep authentication, ownership checks, RLS, and deployment validation. Do not pretend unfinished features work.

## 3. Technology and architecture

Confirmed decision: TypeScript with Next.js and Supabase. Rust is a viable alternative, and Vercel documents a Rust function runtime; it is not excluded by hosting. However, adding a Rust backend to a TypeScript frontend means another build pipeline and API boundary to integrate and test. Safe Rust addresses memory-safety and data-race classes of bugs; it does not automatically enforce ownership of courses, correct quiz grading, safe database policies or secret management. Do not introduce a second language solely for a general security claim. Reconsider Rust only for a demonstrated future need.

- Next.js App Router, TypeScript, React, Tailwind CSS: one web application deployed on Vercel. Select maintained compatible stable versions at implementation time and commit the package lockfile.
- Supabase Auth: managed identity and password recovery. Use its supported server-side session integration.
- Supabase PostgreSQL: relational data, migrations, constraints and row-level security (RLS).
- Supabase Storage: private PDF resources and public course thumbnails in separate buckets. Use short-lived signed URLs for protected files.
- Zod: shared input schemas with mandatory server validation. Use plain text or restricted Markdown initially; avoid arbitrary HTML.
- Vitest and Playwright: meaningful authorization/grading unit tests and critical browser journeys. Test database policies against an isolated test project or local Supabase.
- GitHub and Vercel: source control, CI and preview deployments when accounts are connected. No credentials committed.

Browser -> Next.js pages/actions/routes -> Supabase Auth/PostgreSQL/Storage.

Normal requests use the signed-in user's database context so RLS remains active. Secret/admin clients are isolated server-only code for narrowly defined administrative tasks. Do not use Vercel's local filesystem as persistent storage or process/transcode large videos in web requests. Start with permitted external video embeds; unlisted videos are not strong access control. Protected commercial video needs a dedicated streaming provider later.

Python is not required for this architecture. requirements.txt documents this deliberately; application dependencies belong in package.json and package-lock.json. If the college requires Python, revise the architecture before implementation rather than adding an unused backend.

## 4. Pages and roles

Public: home, course catalog, course detail, login, registration, email verification, forgotten/reset password, privacy and terms.

Student: dashboard, enrolled courses, lesson viewer, quiz attempt/results, profile.

Instructor: dashboard, own courses, course editor, module/lesson management, quizzes, own-course enrollment summary.

Administrator: dashboard, publication queue, user roles/suspension, course moderation, audit events.

| Operation | Visitor | Student | Instructor | Administrator |
| --- | --- | --- | --- | --- |
| Read published metadata | Yes | Yes | Yes | Yes |
| Read full lessons/resources | Explicit previews | Enrolled courses | Own or enrolled courses | Moderation access |
| Enroll/update progress/take quiz | No | Own account | Own account | Own account |
| Create/edit courses | No | No | Own courses | Moderation |
| Publish courses/change roles | No | No | Submit for review only | Yes |
| Read grades | No | Own | Own-course learners | Moderation/support |

## 5. Data model

Use UUID keys, UTC timestamps, explicit foreign keys and migration-controlled schema. Define retention/deletion behavior before adding cascading deletes.

| Table | Main fields and constraints |
| --- | --- |
| profiles | id references auth.users, display_name, avatar_path; no editable privileged role fields |
| user_roles | user_id unique, role (student/instructor/admin), suspended_at; administrator-controlled |
| categories | id, name, unique slug |
| courses | id, instructor_id, category_id, title, unique slug, summary, thumbnail_path, status (draft/pending/published/archived), timestamps |
| modules | id, course_id, title, position; unique course/position |
| lessons | id, module_id, title, content, video_url, position, is_preview; unique module/position |
| lesson_resources | id, lesson_id, storage_path, filename, MIME type, size |
| enrollments | id, student_id, course_id, enrolled_at; unique student/course |
| lesson_progress | enrollment_id, lesson_id, completed_at; unique enrollment/lesson, enforce same course |
| quizzes | id, course_id, title, pass_percentage, attempt_limit |
| quiz_questions | id, quiz_id, prompt, position |
| quiz_options | id, question_id, label; no client-readable answer flags |
| quiz_answer_keys | question_id, correct_option_id; private schema or restricted server-only access |
| quiz_attempts | id, quiz_id, student_id, submitted_at, score, submission_key; unique idempotency key per student |
| quiz_responses | attempt_id, question_id, selected_option_id; validate membership in quiz/question |
| audit_events | id, actor_id, action, target_type, target_id, timestamp, minimal metadata; append-only |

Compute progress from completed lessons in the enrolled course. Server calculates quiz scores in a transaction and enforces attempt limits under concurrent submissions. Never accept client-provided scores, student identities, or privileged roles. Index foreign keys and frequent filters: course status/category, instructor, enrollment student, and lesson/module ordering. Use bounded pagination.

## 6. Security and privacy requirements

- Keep prototype bundles entirely public and fictional. Private lesson content must never be bundled into publicly downloadable frontend assets.
- Separate public curriculum titles/order from protected lesson bodies/video URLs using separate content storage or an explicitly restricted projection; RLS alone does not hide individual columns.
- Enforce publication transitions and immutable instructor ownership in the database, not just the editor. An instructor's update permission must not allow self-publication.
- Use short-lived resource URLs (initial target: five minutes). Suspension blocks new requests/URL issuance; previously issued URLs may work until expiry and downloaded files cannot be recalled.

- Require authenticated, verified identity for enrollment and mutations. Re-check user/session and suspension near each protected read/write; hiding a button is insufficient.
- Enable RLS and explicit grants on every exposed table. Test anonymous access, student A versus student B, instructor A versus instructor B, and admin. Protect storage with equivalent ownership/enrollment policies.
- Only administrators can grant instructor/admin roles. Bootstrap the first administrator through a documented secure operator step, never a public endpoint or default password. Prevent accidental removal of the last active administrator.
- Treat client metadata as untrusted. Public signup cannot set roles. Keep secret keys out of NEXT_PUBLIC variables, browser bundles, logs and Git.
- Validate payload size, IDs, enums, URLs and text length server-side. Use parameterized queries; render escaped text. Permit only approved HTTPS video domains; never fetch arbitrary user URLs server-side.
- Use secure production session cookies through the supported auth integration. Check origin/CSRF requirements for cookie-authenticated mutations; no wildcard credentialed CORS. Use framework protections and test custom routes.
- Apply shared-store or provider-backed rate limits to auth, enrollment, quiz submission and uploads. In-memory counters are insufficient across serverless instances. Return safe errors without account enumeration or internal traces.
- Restrict initial uploads to small PDFs (proposed 10 MB) and thumbnails (proposed 2 MB JPEG/PNG/WebP). Validate file signatures and extensions, randomize paths, enforce quotas, and serve documents as downloads. Exclude SVG/HTML and executable uploads. Keep general student uploads out of MVP; add malware scanning before broadening upload types.
- Set and test CSP for actual embed domains, anti-framing policy, nosniff, referrer policy and permissions policy; HTTPS in production. Avoid CSP allowances added only to silence errors.
- Audit role changes, suspensions and publication decisions. Log request IDs and error categories without passwords, tokens, quiz answer keys or unnecessary personal data.
- Store only necessary student data; do not collect identity documents or payment card data. Provide a contact/deletion process and retention policy before public launch. Decide intended audience and applicable privacy obligations before enrolling minors.
- Isolate test/preview and production credentials/data. Establish backups, verify restore capability, and document rollback. Re-check plan-specific backup availability; a backup checkbox is not a restore test.

These are implementation requirements, not a claim that security is already implemented or that a system can be risk-free.

## 7. Delivery sequence: faculty preview and 1 December deadline

| Stage | Deliverables | Exit check |
| --- | --- | --- |
| 26 November | Resolve stack; scaffold; establish visual direction; implement catalog/course detail | Coherent mobile/desktop foundation with fictional content |
| 27 November | Lesson viewer and dashboard demo; early Vercel preview; request faculty feedback | Basic learning journey works; prototype limits are explicit |
| 28 November | Incorporate available feedback; implement auth/schema/RLS and real enrollment if prioritized | Ownership and authentication checks pass before enabling private data |
| 29 November | Finish persisted progress; add highest-priority faculty-requested management flow | Complete end-to-end slice rather than disconnected screens |
| 30 November | Freeze new features; fix defects; test live deployment; prepare report/screenshots/demo | Implemented-scope checks pass; known limitations documented |
| 1 December | Final smoke test and submission; preserve stable release | Working URL and submission materials ready before the faculty cutoff |

These are target dates, not a guarantee of full-backlog completion. Faculty feedback timing and account setup can affect scope. Track each feedback item with its acceptance criterion, priority and status; implement and demonstrate it in small iterations until faculty approval. Defer quizzes, uploads and full administration unless required and testable in the remaining time. Keep the stable preview usable throughout. Do not wait for feedback to fix known defects or improve accessibility.

## 8. Authenticated MVP acceptance and testing

- Registration/verification/login/reset/logout work, including expired links and invalid credentials.
- Anonymous and unenrolled direct requests cannot read protected lessons or storage objects.
- Students cannot edit roles, someone else's enrollment/progress, or quiz scores.
- Instructor A cannot mutate instructor B's course using a forged identifier.
- Draft course content is not leaked through catalog, search, caches, APIs or asset URLs.
- Suspended users cannot continue using a previously established session to access protected data.
- Enrollment is idempotent; progress can only reference lessons in the enrolled course.
- Grading uses private answer keys, validates option/question associations, and handles duplicate submits.
- Upload rules reject oversized or disguised forbidden files.
- Core journeys pass on desktop and mobile; labeled controls, focus visibility and keyboard use are checked.
- Lint, TypeScript checking, focused unit/integration tests, browser smoke tests and production build pass. Review dependency vulnerabilities before release.
- Seed data uses fictional people and original/authorized teaching material. No real student data in previews.

## 9. Deployment and operations

1. Connect the intended source repository and Vercel account; select compatible Node runtime and framework defaults. Credentials/account actions may require the owner.
2. Create isolated Supabase environments; apply reviewed migrations and storage policies, then seed only test/demo data where appropriate.
3. Configure environment values separately for Development, Preview and Production. NEXT_PUBLIC values enter client builds; rebuild when changing them. Never expose a privileged Supabase secret.
4. Configure production site URL, exact auth callback/reset URLs and reliable transactional email. Avoid permissive production redirect wildcards.
5. Validate preview build and policy tests, then deploy production with HTTPS and perform real account smoke tests.
6. Configure error monitoring, uptime checks, usage/spend alerts, storage limits, backup/restore procedure and an incident contact. Redact logs.
7. Roll back application deployments when needed; database changes need backward-compatible migrations or a separately verified restoration plan.

Vercel Hobby is for personal/non-commercial use. Review eligibility for this college deployment and move to an appropriate commercial plan before monetization. Supabase storage, email, bandwidth and backup capabilities also have plan-dependent limits. No fixed cost or unlimited-free-hosting promise is assumed.

## 10. Growth plan

First measure activation (signup to first lesson), course completion, failed requests, page performance, storage/egress and monthly costs. Cache public catalog data only; avoid shared caching of personalized content. Add indexes from query measurements and use pagination from day one.

After stable use, add course reviews with moderation, certificates with verification codes, and assignments. Add payments only with provider-hosted checkout, signed/idempotent webhooks, entitlement reconciliation and refund rules. Use background jobs for email/report generation and a video platform for protected streaming. Introduce organization/tenant isolation only with an explicit schema and authorization redesign. Reassess backup frequency, recovery objectives, abuse controls and support as usage grows.

## 11. College submission package

Prepare abstract/problem statement, objectives, scope, SRS, use-case diagram, ER diagram, architecture and data-flow diagrams, database dictionary, screenshots, test cases/results, deployment guide, user guide, limitations, future work and references. Record actual implementation evidence; do not claim planned features are delivered. First-preview demo: browse/search -> course curriculum -> lesson -> demo completion -> dashboard progress. Later authenticated MVP demo: instructor submits course -> admin publishes -> student enrolls -> completes lesson -> submits quiz -> sees persisted progress.

## 12. Repository plan

Current files: README.md, PROJECT_PLAN.md, AGENTS.md, requirements.txt, .env, .env.example, .gitignore, docs/RELEASE_CHECKLIST.md.

Implementation will introduce package.json/package-lock.json, src/app, src/components, src/lib, supabase/migrations, supabase/seed.sql, tests and CI configuration. Add vercel.json only if framework defaults are insufficient. Environment templates must track implemented features rather than imaginary credentials.

## Sources checked for architectural planning

- Next.js authentication and authorization: https://nextjs.org/docs/app/guides/authentication
- Next.js data security: https://nextjs.org/docs/app/guides/data-security
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase API keys: https://supabase.com/docs/guides/api-keys
- Vercel function limits: https://vercel.com/docs/functions/limitations
- Vercel Hobby usage: https://vercel.com/docs/plans/hobby
- Vercel Rust runtime: https://vercel.com/docs/functions/runtimes/rust
- Rust safety guarantees and mitigations: https://doc.rust-lang.org/rustc/exploit-mitigations.html

Recheck limits, compatible package versions and pricing when implementing/deploying.



