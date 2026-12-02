# CampusVoice

Login-first student feedback and survey analysis for institutional deployment. The production path uses MongoDB, bcrypt password hashes, short-lived JWT sessions in secure cookies, verified server-side roles, and separate participation and answer collections.

## Included workflows

- **Authentication:** Intellipaat-branded student/faculty role selection, student and faculty self-sign-up with email activation, password reset, login throttling, admin invitations, session revocation, and server-side role checks. Self-registered users only see courses after an administrator assigns them to a course or enrollment.
- **Student:** surveys are limited to enrolled courses; pending/completed lists, local draft autosave, 1–5 ratings, multiple choice, yes/no, open response, and anonymous confirmation receipt.
- **Anonymity:** `SubmissionTracker` contains the unique `(student, survey)` participation key. `Response` contains the survey and answers but has no student field and no response timestamp. Submission writes use a MongoDB transaction. Faculty open-text comments, competency results, topic tags, and sentiment breakdowns are withheld until at least five submissions.
- **Faculty:** faculty can assign feedback to courses assigned to them; enrolled students see those surveys during the open window. The portal shows response counts/rates, assignment progress, rating averages, competency mapping, semester trends, thresholded comments, sentiment, Gemini summaries with a local fallback, CSV export, and browser print.
- **Admin/HOD:** departments, courses, enrollments, account invitations, survey schedules/question builder, CSV imports, low-rating alerts under 3.0, and audit history. HOD data is scoped to its assigned department.
- **Hardening:** Helmet, exact-origin CORS, strict cookies, input validation, XSS sanitization, request size limits, login rate limiting, escaped/formula-safe CSV output, and explicit production startup requirements.

## Requirements and configuration

Node.js 20.19+ and a MongoDB replica set are required. MongoDB transactions need a replica set; MongoDB Atlas meets this requirement. Copy `.env.example` for local configuration and replace all placeholder secrets.

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | Replica-set MongoDB connection string |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters; use a different secret per environment |
| `APP_ORIGIN` | Yes in production | Exact HTTPS app origin, with no path or trailing slash |
| `NODE_ENV` | Yes in production | Set to `production`; disables demo seeding |
| `PORT` | No | HTTP port, default `3000` |
| `TRUST_PROXY` | When proxied | Number of trusted reverse proxies; Render template uses `1` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Production | Institution mail transport for activation/reset links |
| `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | As needed | Mail credentials and sender |
| `GEMINI_API_KEY` | No | Optional Gemini API key; fallback summaries work without it |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.8-flash` |
| `ADMIN_EMAIL`, `ADMIN_NAME` | Admin bootstrap | Initial administrator identity |

Generate a secret with `openssl rand -base64 48`. Do not commit `.env` or send production secrets to source control.

## Local demo with Docker

The Compose stack starts a local single-node MongoDB replica set and the app. Its database is bound only to loopback. Set `JWT_SECRET` in `.env` first.

```sh
cp .env.example .env
docker compose up --build -d
docker compose run --rm --no-deps -e DEMO_PASSWORD='LocalCampusPassphrase2026' app npm run seed:demo
```

Open http://localhost:3000 and sign in using `admin@campusvoice.local`, `faculty@campusvoice.local`, or `student@campusvoice.local` with the `DEMO_PASSWORD` value. Demo fixtures are only for local evaluation. `seedDemo.js` exits before writing anything when `NODE_ENV=production`.

Run checks with `npm ci && npm test`. The app itself starts with `npm start` after the MongoDB URI and secrets are configured.

## Production bootstrap and deployment

1. Create a MongoDB Atlas database with network access restricted to the application and a least-privilege database user. Copy the replica-set URI.
2. Configure the production secrets above, `NODE_ENV=production`, and the public HTTPS `APP_ORIGIN`. Set up SMTP before inviting users; production will fail closed if email transport is absent.
3. Deploy the Dockerfile or use the included Render blueprint. On Render, fill in `MONGODB_URI`, `APP_ORIGIN`, SMTP values, and optional Gemini key in the service environment.
4. Bootstrap the first admin in a protected one-off shell where production environment variables are loaded:

   ```sh
   ADMIN_EMAIL=admin@your-institution.edu ADMIN_NAME='Institution Admin' npm run create:admin
   ```

   This idempotently creates an inactive admin and sends a one-hour activation link. The admin sets their password through the login screen before inviting other accounts.

5. From the Admin portal, add an account or import CSV files. CSV headers:
   - Students/Faculty: `name,email,department_code` (`department_code` optional)
   - Courses: `code,name,department_code,faculty_email,semester`
   - Enrollments: `student_email,course_code,semester`
6. Create surveys as drafts, schedule open/close times, then publish. The first survey answer submission requires MongoDB transaction support.

### Run the service

```sh
npm ci
npm start
```

The server listens on `0.0.0.0:$PORT`. `/api/health` is a liveness check. HTTPS termination belongs at the hosting proxy; the session cookie is always `HttpOnly`, `Secure`, `SameSite=Strict`, and valid for two hours.

### Verification checklist

- Visit `/` signed out: only the institutional login and password recovery views should appear. Direct portal URLs redirect to login or the signed-in role's own portal.
- Activate an invited Student, Faculty, and Admin/HOD account; verify each lands at its role-specific route. Wrong-role API calls return `403` and missing/expired sessions return `401`.
- Enroll a student in two courses and confirm they see only open surveys for those courses. Save a draft, reload, submit, and verify history confirms participation without exposing answers.
- Submit twice to one survey: the unique tracker index returns a conflict and only one answer document exists. Confirm no identity field exists in `Responses`.
- As Faculty, verify another instructor's courses are absent. Comments/sentiment/themes remain hidden below five responses and appear when the threshold is reached.
- As Admin/HOD, test department scope, course/enrollment management, draft/publish/close schedules, each CSV import type, low-rating alerts, and audit entries for changes/exports.
- Export analytics and appraisal CSV, open the print report, and check spreadsheet cells beginning with `=`, `+`, `-`, or `@` are neutralized.
- Confirm account activation and password reset links expire after one hour and are single-use; logout/reset revokes the old session.

## Structure

`server/index.js` wires the Express API and middleware. `server/models/` defines persistence and the anonymity indexes. `server/middleware/auth.js` authenticates JWT sessions and checks roles. `server/services/` contains CSV parsing/export, account mail, sentiment, and Gemini fallback logic. `server/seedDemo.js` is local-only; `server/createAdmin.js` is the production bootstrap. `public/app.js` implements the login-first role portals and `public/styles.css` provides responsive styles.

Before a real institutional launch, connect the institution's identity and email systems, configure backups/retention and monitoring, set data processing terms for optional Gemini summaries, and review privacy requirements with the institution. Do not enable third-party summarization until those terms are approved; without a Gemini key, local summaries are used.
