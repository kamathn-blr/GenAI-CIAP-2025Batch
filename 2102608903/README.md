# Curio — Online Learning and Course Management System

A self-paced online learning and course management web application built with Next.js (App Router), TypeScript, and Supabase, deployed on Vercel.

**Live site:** https://curio-omega-one.vercel.app

## Current status

Implemented and live on Vercel:

- **Public demo mode (`/`, `/dashboard`, `/courses/[id]`):** Searchable course catalog, category and duration filters, sample lessons, and browser-local progress tracking.
- **Authentication (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/callback`):** Supabase Auth with `HttpOnly` token cookies. Public signups always create a `student` account.
- **Authenticated classroom (`/classroom`, `/profile`):** Course enrollment, persisted lesson completion across devices, profile management, and two-step account deletion.
- **Faculty & Admin workspaces (`/faculty`, `/admin`):** Role-protected draft course and lesson authoring, review submission, course publication/archiving, user role/suspension management, and audit logging.
- **Study Assistant & APIs (`/api/v1/assistant`, `/api/v1/courses`, `/api/v1/courses/[id]`):** Lesson-aware study assistant drawer, public catalog JSON API, and an operator-triggered signed webhook sender (`scripts/send-catalog-webhook.mjs`).
- **Hardening:** Security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production), disabled browser/server source maps, server-side Zod validation, and rate limiting.

## Project docs

- [Project goals](PROJECT_GOALS.md)
- [Project plan](PROJECT_PLAN.md)
- [Release checklist](docs/RELEASE_CHECKLIST.md)
- [Integration guide](docs/INTEGRATIONS.md)
- [Agent instructions](AGENTS.md)

## Environment

`.env` is local and never committed. Copy `.env.example` to `.env` for local development and set production values separately in Vercel. Never commit credentials or privileged keys.

## Dependencies and verification

This is a JavaScript/TypeScript project (`requirements.txt` intentionally contains no Python packages; all dependencies are in `package.json` and `package-lock.json`).

```bash
npm install
npm run dev
```

Verification commands (Node 22.18+ or compatible LTS):

```bash
npm run lint
npm run typecheck
npm run build
```
