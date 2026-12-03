# DeadlineAI — Supabase & Vercel Migration Guide

This document provides complete instructions for the migration from the local Flask + SQLite backend to **Supabase (PostgreSQL, Auth, Edge Functions) + Vercel**.

---

## 1. Architecture Overview

| Component | Previous Architecture | New Architecture |
| :--- | :--- | :--- |
| **Frontend Hosting** | Localhost (Vite) | **Vercel** (`dist/` build with SPA fallback) |
| **Database** | SQLite (`smart_task_manager.db`) | **Supabase PostgreSQL** (`your-project-ref`) |
| **Authentication** | Flask JWT + custom password hashing | **Supabase Auth** (email/password with auto profiles) |
| **Data Access** | Flask REST API (`localhost:5001/api/...`) | **Direct Supabase PostgREST Client** + strict RLS |
| **Row Level Security** | Python user_id checks | **PostgreSQL RLS** (`auth.uid() = user_id`) |
| **AI Features** | Flask `/api/ai/...` routes | **Supabase Edge Functions** (Gemini REST API server-side) |

---

## 2. Step 1: Apply SQL Migrations to Supabase

The migration files are stored in `supabase/migrations/`:
1. `supabase/migrations/20241129000001_initial_schema.sql`
2. `supabase/migrations/20241129000002_rls_policies.sql`

### How to apply via Supabase Dashboard:
1. Open your project's Supabase Dashboard.
2. Navigate to **SQL Editor** in the left navigation.
3. Paste and run the contents of `20241129000001_initial_schema.sql` (Creates tables: `profiles`, `tasks`, `assignments`, `subtasks`, `study_plans`, `study_sessions`, `notifications`, `chat_messages`, `user_settings`, plus user creation trigger).
4. Paste and run the contents of `20241129000002_rls_policies.sql` (Enables RLS on every table and configures strict `auth.uid()` policies for SELECT, INSERT, UPDATE, DELETE).

---

## 3. Step 2: Deploy Edge Functions & Configure AI Secrets

The Edge Functions reside in `supabase/functions/`:
- `ai-task-extraction`: Natural language task parsing with relative deadline calculation.
- `ai-assistant`: Aura AI conversational assistant grounded in real database context.
- `ai-study-planner`: Personalized weekly study plan generator.
- `ai-assignment-breakdown`: Automatic milestone breakdown.

### Deploying via Supabase CLI:
```bash
# Log in to Supabase CLI
supabase login

# Link your Supabase project
supabase link --project-ref your-project-ref

# Set Gemini API Key secret on the project
supabase secrets set GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
supabase secrets set GEMINI_MODEL="gemini-flash-lite-latest"

# Deploy all Edge Functions
supabase functions deploy ai-task-extraction
supabase functions deploy ai-assistant
supabase functions deploy ai-study-planner
supabase functions deploy ai-assignment-breakdown
```

---

## 4. Step 3: Migrate Existing SQLite Records (Optional)

A migration utility has been provided at `scripts/migrate_sqlite_to_supabase.py`.

```bash
# Set your service role key (find this in Supabase Project Settings -> API)
export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"

# Run migration to import SQLite records under a specific user
python scripts/migrate_sqlite_to_supabase.py --target-email your-account@example.com
```

*Note: Before running, an automated backup of the database is created at `backend/instance/smart_task_manager.db.backup_<timestamp>`.*

---

## 5. Step 4: Deploy Frontend to Vercel

### 1. Vercel Project Configuration
- **Framework Preset**: `Vite`
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Install Command**: `npm install`

### 2. Environment Variables in Vercel
Add the following in your Vercel Project Settings → Environment Variables:

| Key | Value |
| :--- | :--- |
| `VITE_SUPABASE_URL` | `https://your-project-ref.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `your_supabase_publishable_key` |

> **Security Note**: Never expose `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in Vercel. They are kept securely inside Supabase Edge Function secrets.

### 3. SPA Routing Fallback
A `vercel.json` file is already in `frontend/vercel.json` with rewrite rules to ensure client-side routing with React Router functions on page refresh.

---

## 6. Verification & Testing

All 8 application modules have been updated to connect directly to Supabase:
- **Dashboard**: Real-time KPI counts, today's action items, upcoming deadlines, charts.
- **My Tasks**: Task CRUD, subtasks, priority badges, status toggles.
- **Assignments**: Coursework management, urgency indicator, milestone progress sync.
- **AI Task Creator**: Extract structured task details from natural language with user confirmation review.
- **AI Assistant (Aura)**: Chat with database-grounded context.
- **AI Study Planner**: Weekly schedule generation and session checkboxes.
- **Calendar**: Deadlines dynamically loaded from tasks and assignments.
- **Analytics & Settings**: Metrics and user preferences stored in Supabase profiles & user_settings.
