# DeadlineAI — Smart Task and Assignment Deadline Manager

DeadlineAI is a Generative AI productivity application for students. It combines task and assignment tracking with Google Gemini-assisted planning so users can turn natural-language work descriptions into structured, actionable study plans.

## Problem statement

Students often manage assignments, deadlines, and study time across disconnected tools. DeadlineAI provides one place to organise that workload, surface urgent work, and use AI to break down complex tasks and draft practical study plans.

## Main features

- Email/password authentication and user-scoped data access through Supabase Auth and Row Level Security (RLS).
- Task and assignment management, subtasks, deadlines, priority/status tracking, notifications, calendar, dashboard, analytics, and settings.
- Gemini-powered natural-language task extraction, priority guidance, assignment breakdown, study-plan generation, and a contextual productivity assistant.
- Supabase Edge Functions that keep the Gemini API key server-side.
- SQL migrations for the PostgreSQL schema, profiles, and RLS policies.
- A Flask backend implementation and automated test suite retained for local API development and validation.

## Technology stack

- Frontend: React, Vite, Tailwind CSS, React Router, Axios, Recharts, and Lucide React.
- Backend/data: Supabase Auth, PostgreSQL, PostgREST, Edge Functions (Deno/TypeScript), and SQL migrations.
- AI: Google Gemini REST API, called from server-side Edge Functions.
- Local API/test implementation: Python, Flask, SQLAlchemy, PyJWT, pytest, and `google-genai`.

## Project structure

```text
2102508446/
├── frontend/                 # React/Vite client
├── backend/                  # Flask API implementation and pytest suite
├── supabase/
│   ├── migrations/           # PostgreSQL schema and RLS migrations
│   └── functions/            # Gemini-enabled Supabase Edge Functions
├── scripts/                  # SQLite-to-Supabase migration utility
├── SUPABASE_VERCEL_MIGRATION.md
├── .env.example              # Safe placeholder template only
└── README.md
```

## Setup

### 1. Configure Supabase and Gemini

Create a Supabase project, then apply the SQL files in `supabase/migrations/` in filename order. Configure your own project secrets before deploying the Edge Functions:

```bash
supabase secrets set GEMINI_API_KEY=your_gemini_api_key
supabase secrets set GEMINI_MODEL=gemini-2.5-flash
supabase functions deploy gemini-chat
supabase functions deploy ai-task-extraction
supabase functions deploy ai-assistant
supabase functions deploy ai-study-planner
supabase functions deploy ai-assignment-breakdown
```

Copy `frontend/.env.example` to `frontend/.env` and replace only these placeholders with values from your own Supabase project:

| Variable | Placeholder |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://your-project-ref.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `your_supabase_publishable_key` |

`GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` must never be put in the frontend environment file or committed to Git.

### 2. Run the frontend

```bash
cd frontend
npm install
npm run dev
```

For a production build check:

```bash
npm run build
```

### 3. Optional local Flask backend

The project also includes the original Flask API implementation. Copy `backend/.env.example` to `backend/.env`, replace the placeholder secrets, then run:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python run.py
```

Run its automated tests with:

```bash
cd backend
pytest tests/ -v
```

## Security

This submission intentionally excludes `.env` files, local databases, deployment metadata, dependency folders, build output, and generated caches. Environment templates contain placeholders only. Never commit Gemini keys, Supabase service-role keys, access tokens, passwords, or personal data.

## Additional documentation

See `SUPABASE_VERCEL_MIGRATION.md` for the Supabase/Vercel migration workflow. Its configuration examples use placeholders so the project can be connected to a separate Supabase instance safely.
