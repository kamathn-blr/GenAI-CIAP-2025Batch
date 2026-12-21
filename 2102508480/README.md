# TeamMate AI

**Your Intelligent Workspace for Smarter Team Collaboration.**

TeamMate AI is a full-stack, SaaS-grade group project collaboration and task management platform built for student teams and small engineering groups. It combines structured project management (teams, role-based permissions, Kanban boards, milestones, calendars, analytics, and PDF/CSV reporting) with a database-connected **Google Gemini AI Assistant** capable of planning projects, generating tasks, suggesting skill-balanced assignments, scheduling deadlines, analyzing risks, parsing meeting notes, and executing natural-language task actions.

---

## Table of Contents
1. [Problem Statement & Objectives](#1-problem-statement--objectives)
2. [Main Features](#2-main-features)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [Database Design](#5-database-design)
6. [AI Integration Architecture](#6-ai-integration-architecture)
7. [Local Installation & Setup](#7-local-installation--setup)
8. [Environment Variables](#8-environment-variables)
9. [Database Migrations (Alembic)](#9-database-migrations-alembic)
10. [Testing](#10-testing)
11. [Deployment Guide (Vercel, Render, Supabase)](#11-deployment-guide-vercel-render-supabase)
12. [Future Enhancements](#12-future-enhancements)

---

## 1. Problem Statement & Objectives

Student and small-team group projects frequently suffer from unclear ownership, missed deadlines, uneven workloads, and disconnected meeting notes. TeamMate AI solves this by unifying:
- **Structured execution**: Teams, role-based access control (`Team Leader` vs `Team Member`), Kanban task workflows, milestones, and calendar views.
- **Grounded Generative AI**: A Gemini-powered assistant that reads real PostgreSQL project telemetry, validates structured JSON outputs with Pydantic, and executes authorized backend operations instead of inventing mock data.

---

## 2. Main Features

- **Authentication & User Profiles**: JWT authentication, `bcrypt` password hashing, registration with duplicate prevention, profile & skills management, password changes, and optional SMTP password resets.
- **Team Workspace & RBAC**: Create/edit/delete teams, generate secure time-limited invitation tokens/links, join via token, manage `Team Leader` / `Team Member` roles, and inspect member skills and active workload.
- **Project Management**: Create/edit/delete projects, track status (`Planning`, `Active`, `On Hold`, `Completed`), priority, completion percentages, team avatars, and milestones.
- **Task Management & Kanban Board**: Drag-and-drop Kanban (`To Do`, `In Progress`, `In Review`, `Completed`) with optimistic UI updates and rollback on failure, list view, filtering/sorting, effort tracking, comments, and overdue detection.
- **TeamMate AI Assistant (Gemini)**:
  - **Conversational AI Chatbot** with persistent PostgreSQL chat history (`chat_conversations`, `chat_messages`), Markdown rendering, suggested prompts, and tool/function calling with confirmation prompts for sensitive actions.
  - **AI Project Planner**: Generates phases, tasks, effort estimates, dependencies, milestones, and deadlines—editable before saving.
  - **AI Task Generator**: Generates non-overlapping tasks for any feature/prompt with selective saving.
  - **AI Task Assignment Assistant**: Recommends member assignments using real member skills and active task workload.
  - **AI Deadline Scheduler**: Suggests logical start/due dates with testing buffers and deadline-overrun warnings.
  - **AI Risk Detection & Executive Summary**: Identifies overdue tasks, workload imbalance, and unassigned critical items.
  - **Meeting Notes to Tasks**: Extracts tasks, matched assignees, and deadlines from raw meeting notes.
- **Calendar, Notifications & Reports**: Month/Week/Day calendar, real-time in-app notification center + activity logs, Recharts analytics dashboards, CSV export, and ReportLab PDF export.
- **Light & Dark Mode**: Persistent per-user theme preference with Tailwind CSS.

---

## 3. Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts, Framer Motion, React Hook Form, React Markdown
- **Backend**: Python, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, bcrypt, SlowAPI, ReportLab
- **Database**: PostgreSQL (hosted on Supabase PostgreSQL in production)
- **Generative AI**: Google Gemini API via the official `google-genai` Python SDK

---

## 4. System Architecture

```
React + Vite (Vercel)
       │  HTTPS + JWT Bearer Token
       ▼
FastAPI REST API (Render)
  ├── Auth, Teams, Projects, Tasks, Reports, Notifications Routers
  ├── RBAC & Authorization Dependencies (deps.py)
  ├── AI Service + Tool Dispatcher (google-genai + Pydantic schemas)
  └── SQLAlchemy ORM + Alembic Migrations
       │
       ▼
PostgreSQL (Supabase / Local Docker)
```

---

## 5. Database Design

All timestamps are stored in UTC (`DateTime(timezone=True)`). The schema includes 15 relational tables managed via Alembic (`backend/alembic/versions/0001_initial_schema.py`):
1. `users`
2. `teams`
3. `team_members`
4. `invitations`
5. `projects`
6. `project_members`
7. `milestones`
8. `tasks`
9. `task_comments`
10. `task_dependencies`
11. `chat_conversations`
12. `chat_messages`
13. `notifications`
14. `activity_logs`
15. `meeting_notes`

---

## 6. AI Integration Architecture

- Located in `backend/app/services/ai_service.py`, `backend/app/services/ai_tools.py`, and `backend/app/prompts/system_prompts.py`.
- Uses `google.genai.Client(api_key=settings.GEMINI_API_KEY)` with:
  - **Structured JSON outputs** (`response_mime_type="application/json"`, `response_schema=<PydanticModel>`) for plans, task lists, assignments, deadline schedules, risk reports, and meeting note extraction.
  - **Function / Tool Calling** for chatbot operations (`get_project_details`, `get_project_tasks`, `get_pending_tasks`, `get_overdue_tasks`, `calculate_project_progress`, `create_task`, `update_task_status`, `assign_task`, `update_task_deadline`, `analyze_project_risks`).
- Gemini never executes raw SQL or accesses the database directly; every tool runs through permission-checked backend service functions.

---

## 7. Local Installation & Setup

### Option A: Docker Compose (PostgreSQL + Backend)
```bash
cp backend/.env.example backend/.env
# Add your GEMINI_API_KEY and SECRET_KEY to backend/.env
docker compose up --build
```

### Option B: Manual Local Setup

#### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL, SECRET_KEY, and GEMINI_API_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
Interactive Swagger API docs: `http://localhost:8000/docs`  
Health check: `GET http://localhost:8000/health`

#### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 8. Environment Variables

### Backend (`backend/.env`)
| Variable | Description |
|---|---|
| `SECRET_KEY` | Random JWT signing secret (min 32+ chars) |
| `DATABASE_URL` | PostgreSQL connection URI (`postgresql+psycopg://...`) |
| `GEMINI_API_KEY` | Google Gemini API key from Google AI Studio |
| `GEMINI_MODEL` | Default `gemini-3.6-flash` |
| `CORS_ORIGINS` | Comma-separated frontend origins (e.g. `https://your-app.vercel.app`) |
| `FRONTEND_URL` | Public frontend URL used in invitation links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | Optional SMTP settings; if omitted, invitations & alerts work in-app without claiming email delivery |

### Frontend (`frontend/.env`)
| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Backend API base URL (e.g. `https://teammate-ai-api.onrender.com/api`) |

---

## 9. Database Migrations (Alembic)

```bash
cd backend
# Apply all migrations
alembic upgrade head

# Create a new migration after model edits
alembic revision --autogenerate -m "describe_change"
```

---

## 10. Testing

### Backend (`pytest`)
```bash
cd backend
pytest -v
```
Tests cover registration, duplicate-email prevention, login, JWT auth protection, team creation/invitations/joining, role-based permissions (`Team Leader` vs `Team Member`), project & task CRUD, Kanban status updates, reports, CSV/PDF exports, and AI structured validation + missing-key error handling.

### Frontend (`vitest`)
```bash
cd frontend
npm test
npm run build
```

---

## 11. Deployment Guide (Vercel, Render, Supabase)

### 1. Database on Supabase
1. Create a new Supabase project.
2. Copy the **Connection Pooler / Direct PostgreSQL** URI (`Settings -> Database`).
3. Format it for SQLAlchemy psycopg3:
   `postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require`

### 2. Backend on Render
1. Push the repository to GitHub.
2. On Render, create a new **Web Service** (or use `render.yaml` Blueprint) pointing to `backend/`.
3. Build command: `pip install -r requirements.txt`
4. Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Set environment variables: `DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `CORS_ORIGINS`, `FRONTEND_URL`.
6. Verify `GET https://<your-render-url>/health` returns `{"status": "ok"}`.

### 3. Frontend on Vercel
1. Import the GitHub repository into Vercel and set the Root Directory to `frontend`.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. Set `VITE_API_BASE_URL=https://<your-render-url>/api`.
4. `frontend/vercel.json` is included to handle SPA client-side routing rewrites.

---

## 12. Future Enhancements
- Real-time WebSocket updates for live Kanban board sync across teammates.
- GitHub / Slack webhook integrations for automated commit-to-task status updates.
- File attachments on tasks using Supabase Storage buckets.
