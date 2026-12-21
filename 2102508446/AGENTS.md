# AGENTS.md - Smart Task and Assignment Deadline Manager

## 1. System Architecture Overview

Smart Task and Assignment Deadline Manager is a modern full-stack SaaS-style productivity application for students with deep Generative AI integration using Google Gemini.

### Technology Stack
- **Frontend**: React 18+ (Vite), Tailwind CSS, React Router v6, Axios, Lucide React, Recharts, React Hot Toast.
- **Backend**: Python 3, Flask, Flask-CORS, SQLAlchemy ORM, SQLite (Postgres-ready schema), PyJWT, Werkzeug Security, Python-dotenv.
- **Generative AI**: Google Gemini API via official modern SDK (`google-genai` / REST fallback with structured schema output), model configurable via environment variable (default: `gemini-2.5-flash`), clean abstract AI provider layer with graceful fallback when key is not present or quota is exceeded.

### Project Structure
```
smart-task-manager/
├── frontend/
│   ├── src/
│   │   ├── components/      # UI components (Navbar, Sidebar, Modals, StatCards, AI widgets)
│   │   ├── pages/           # Dashboard, Tasks, Assignments, Planner, Assistant, Calendar, Analytics, Settings, Auth
│   │   ├── layouts/         # AppLayout with sidebar/topbar
│   │   ├── hooks/           # Custom hooks (useTheme, useAuth, useNotifications)
│   │   ├── services/        # API client modules
│   │   ├── context/         # AuthContext, ThemeContext, NotificationContext
│   │   ├── utils/           # Formatters, date helpers, urgency calculators
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── routes/          # auth, tasks, assignments, ai, study_plans, calendar, notifications, analytics, settings, chat
│   │   ├── models/          # User, Task, Assignment, Subtask, StudyPlan, StudySession, Notification, ChatMessage, UserSetting
│   │   ├── services/        # Business logic & urgency scoring
│   │   ├── ai/              # GeminiProvider, AIProviderBase, PromptTemplates, SafeParsers
│   │   ├── utils/           # Auth decorator, validation, JSON response formatters
│   │   └── __init__.py      # App factory
│   ├── tests/               # pytest test suite covering auth, tasks, AI validation, isolation
│   ├── config.py
│   ├── requirements.txt
│   └── run.py
│
├── .gitignore
├── .env.example
├── README.md
└── AGENTS.md
```

## 2. Coding Conventions & Standards
- **RESTful API**: Standardized JSON envelope: `{"success": true, "data": ..., "message": "..."}` or `{"success": false, "error": "..."}`.
- **HTTP Status Codes**: 200 for OK, 201 for Created, 400 for Bad Request, 401 for Unauthorized, 403 for Forbidden, 404 for Not Found, 500 for Internal Error.
- **Data Isolation**: Every SQL query filtering tasks, assignments, subtasks, plans, notifications, settings, and chat history MUST filter by `user_id == current_user.id`.
- **Database Migrations / Schema**: Tables auto-created via `db.create_all()` in development with indexed foreign keys.
- **Frontend Code**: Clean functional React components, hooks-based state, dark/light theme classes using Tailwind's `dark:` variant, responsive grid layouts.

## 3. Security Rules
- **Password Security**: Passwords hashed using `werkzeug.security.generate_password_hash` (PBKDF2/scrypt).
- **Authentication**: JWT token verification via `@token_required` decorator. Tokens passed via `Authorization: Bearer <token>` header.
- **No Hardcoded Secrets**: Secrets and API keys read strictly from environment variables (`.env`).
- **AI Safety**:
  - No arbitrary SQL generation or execution by AI. The chatbot uses structured database query context prepared securely in Python.
  - Strict JSON validation on all AI output schemas before returning to frontend.
  - User confirmation required before saving AI natural-language extracted tasks.

## 4. Development & Running Instructions
- Backend:
  ```bash
  cd backend
  python3 -m venv venv
  source venv/bin/activate
  pip install -r requirements.txt
  python run.py
  ```
- Frontend:
  ```bash
  cd frontend
  npm install
  npm run dev
  ```
- Tests:
  ```bash
  cd backend
  pytest
  ```
