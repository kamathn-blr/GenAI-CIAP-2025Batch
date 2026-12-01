# Project goals

## Purpose

Build an Online Learning and Course Management System that brings course discovery, organized lessons, enrollment and learning progress into one accessible website. Students should understand what to study next; instructors should be able to manage their teaching material; administrators should control publication and access.

## Delivery commitment

Submit a basic working website by **1 December 2026**, with an early version for faculty review. Record feedback, prioritize it, implement small changes, verify them, and demonstrate the updated version until the faculty accepts the project. The complete platform is a roadmap, not a claim about the first submission.

## Confirmed technology

Next.js App Router, TypeScript, Tailwind CSS and Supabase, with deployment on Vercel. Rust is not part of the initial architecture. Application dependencies use package.json and its lockfile; requirements.txt remains empty of Python dependencies unless actual Python tooling is introduced.

## First-review success criteria

- A visitor can browse and search a small catalog of original sample courses and view a course's curriculum.
- A learner can open a lesson, demonstrate enrollment, mark a lesson complete and see progress in a dashboard.
- Any browser-local enrollment/progress is visibly labeled as demo-only, persists after refresh in that browser, and can be reset. It does not imply an authenticated account or cross-device storage.
- Navigation works on desktop and mobile, with keyboard-accessible controls and useful empty/error states.
- The live preview loads successfully and the demonstrated journey passes a smoke test. Account provisioning may require the owner; deployment is not complete until a real URL is verified.
- Faculty feedback and known limitations are recorded honestly. Planned features are not presented as working controls.

## Functional platform goals after the preview

Add verified login, secure enrollment and persisted progress; then prioritize instructor course management, administrative publication and server-graded quizzes according to faculty feedback. Authentication, database policies and ownership checks must be tested before real private data is introduced. Payments, live teaching, AI features and certificates are outside the first review.

## Quality and security

Favor concise, understandable code and a deliberate learning-focused interface. Validate input, enforce authorization near data access, protect secrets and use database/storage access policies. Test the important user journeys and permission boundaries. Passing checks and resolving known blocking defects are release criteria; zero bugs or vulnerabilities cannot be guaranteed.

## Team workflow

The coordinating agent owns scope, architecture decisions, integration and final review. Delegate independent tasks with explicit file ownership and acceptance criteria; reviewers return evidence and actionable findings. Run up to three specialist subagents alongside the coordinator under this session's four-agent concurrency limit. Add or reuse specialists when useful, rather than targeting an arbitrary agent count.

Before integrating work, check its fit with the plan, simplicity, permissions, error handling and relevant tests. Agent agreement alone is not evidence of correctness. Use applicable skills and official documentation when needed; do not install unrelated tools or claim expertise merely from reading a page.

## Supporting documents

- PROJECT_PLAN.md: implementation roadmap, data model and delivery dates.
- docs/RELEASE_CHECKLIST.md: verification gates and evidence.
- AGENTS.md: repository working rules.

Status on 26 November 2026: first-preview source implemented and seven data/progress tests pass; integrated verification and deployment remain pending.

