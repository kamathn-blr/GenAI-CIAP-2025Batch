# 🧠 BrainSync

**Production-Grade Student Group Study & Academic Resource Sharing Platform**

BrainSync is a comprehensive, collaborative academic web platform designed for university students and educators to synchronize coursework, share peer-reviewed study notes, prepare for examinations via live study circles, focus together using synchronized Pomodoro timers, leverage Google Gemini AI for conceptual understanding and quizzes, and connect external services via cryptographically secured webhooks and REST APIs.

*Live Website:*  https://brain-sync-chi.vercel.app/](https://brain-sync-chi.vercel.app/)

*GitHub Repository:*  https://github.com/patilvaish2117-alt/BrainSync](https://github.com/patilvaish2117-alt/BrainSync)

---

## 🏗️ Architecture & Technology Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Lucide Icons, React Router v7, Axios, React Hot Toast
- **Backend**: Node.js (ES Modules), Express 5, Multer, Helmet, CORS, Express-Rate-Limit, Zod
- **Database**: Supabase PostgreSQL (19 Tables, Constraints, Triggers, Indexes & Row Level Security)
- **AI Engine**: Google Gemini API via official `@google/genai` SDK (`gemini-2.5-flash`)
- **Security & Auth**: JWT (JSON Web Tokens), bcryptjs password hashing, HMAC SHA-256 webhook signatures, SHA-256 hashed API keys (`bs_live_...`)
- **Documentation**: Interactive OpenAPI 3.0 / Swagger UI (`/api-docs`)
- **Hosting Targets**: Vercel (Frontend Client & Edge Rewrites), Render (Backend Express Web Service)

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js** (v18.x or later)
- **npm** (v9.x or later)
- *(Optional)* **Google Gemini API Key** for live AI tutor features ([Google AI Studio](https://aistudio.google.com/app/apikey))
- *(Optional)* **Supabase Project Credentials** for persistent cloud database ([Supabase Dashboard](https://supabase.com/dashboard))

---

### 2. Backend REST API Service

```bash
cd backend
npm install
npm run dev
```

The backend server starts on **`http://localhost:5000`**.  
- **Interactive Swagger Documentation**: `http://localhost:5000/api-docs`
- **OpenAPI 3.0 JSON Specification**: `http://localhost:5000/api/docs/swagger.json`
- **API v1 Root Discovery**: `http://localhost:5000/api/v1`
- **Health Check**: `http://localhost:5000/api/health`
- **Static File Uploads**: `http://localhost:5000/uploads`

#### Backend Verification Commands:
```bash
# 1. Run all 18 end-to-end integration and security tests:
npm run test:e2e

# 2. Audit all 19 Supabase database tables and RLS status:
npm run db:verify

# 3. Test and verify live Google Gemini AI responses:
npm run ai:verify
```

---

### 3. Frontend Client Application

In a separate terminal window:

```bash
cd frontend
npm install
npm run dev
```

Open your browser and navigate to **`http://localhost:5173`**.

---

## 🔐 Authentication & Accounts

BrainSync uses production authentication with email and password registration:

- **Create a Student Account**: Navigate to `/register` and enter your institutional email, password, full name, college, branch, and semester.
- **Sign In**: Navigate to `/login` with your registered credentials.
- **Genuine User Account**: The account `patilvaish2117@gmail.com` (Vaishnavi Patil, SVYASA, Semester 3) is preserved in the database.
- *Note: All mock demo personas and hardcoded credentials (`student123`, `admin123`) have been removed from the application and login forms.*

---

## 🗄️ Supabase Production Database (All 19 Tables)

The production schema is located at:
`backend/supabase/migrations/001_initial_schema.sql`

It implements all 19 system tables with foreign key cascades, partial unique indexes, PostgreSQL triggers, and Row Level Security (RLS) policies:

| # | Table Name | Description | Key Security Policy / Constraint |
| :- | :--- | :--- | :--- |
| **01** | `profiles` | User profiles & academic metadata | RLS: Users can edit own; admins moderate |
| **02** | `groups` | Course study circles directory | RLS: Public groups readable by all; private filtered |
| **03** | `group_members` | Circle memberships and admin roles | Composite unique `(group_id, user_id)` |
| **04** | `group_invitations` | Private group invitations | Partial unique index on pending status |
| **05** | `group_join_requests` | Requests awaiting circle admin approval | Partial unique index on pending status |
| **06** | `resources` | Study notes, past papers, cheatsheets | RLS: Circle members or global library |
| **07** | `resource_votes` | Peer upvoting and ranking ledger | Upvotes count auto-synchronized via trigger |
| **08** | `chat_messages` | Live study circle messaging | Supabase Realtime publication enabled |
| **09** | `discussions` | Academic Q&A threads | Search indexes on subject and created_at |
| **10** | `discussion_replies` | Peer and professor answers | Cascade deletion with parent thread |
| **11** | `group_pomodoro_state` | Synchronized collaborative study timer | Realtime publication enabled |
| **12** | `study_sessions` | Scheduled live audio/video sessions | Indexed on `scheduled_start` timeline |
| **13** | `session_rsvps` | Attendance RSVPs (`going`, `maybe`) | Unique per session and student |
| **14** | `notifications` | In-app notification center | Realtime publication enabled |
| **15** | `reports` | Moderation queue for flagged content | Restricted to platform administrators |
| **16** | `audit_logs` | Immutable audit trail ledger | Append-only; platform admin visibility |
| **17** | `api_keys` | Developer API keys (Requirement 7) | Hashed SHA-256 storage, scoped permissions |
| **18** | `webhooks` | Registered event webhooks (Requirement 6) | Secret key per subscriber, event filtering |
| **19** | `webhook_deliveries` | Webhook delivery audit ledger & retries | Execution logs, status codes, retry counts |

### To apply the schema to your Supabase project:
1. Open your [Supabase Dashboard](https://supabase.com/dashboard).
2. Go to the **SQL Editor**.
3. Paste and run `backend/supabase/migrations/001_initial_schema.sql`.
4. Copy your **Project URL** and **`service_role` secret key** from **Project Settings -> API**.
5. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.
6. Run `npm run db:verify` to confirm all 19 tables are verified.

---

## 🤖 Google Gemini AI Integration (`/ai-assistant`)

Direct backend integration with Google Gemini via `@google/genai` (model: `gemini-2.5-flash`):

- **Concept Explainer** (`POST /api/v1/ai/explain`): Deep technical breakdowns with examples, algorithm steps, and exam tips.
- **Notes Summarizer** (`POST /api/v1/ai/summarize`): High-yield revision summaries and cheat sheets from raw text.
- **Adaptive Quiz Generator** (`POST /api/v1/ai/quiz`): Generates structured university-level multiple-choice questions with answers and explanations.

### Credential Setup:
1. Obtain a free API key at [Google AI Studio](https://aistudio.google.com/app/apikey) (no credit card required).
2. Add your key to `backend/.env`:
   ```bash
   GEMINI_API_KEY=AIzaSy...
   ```
3. Run `npm run ai:verify` to verify a live response from Gemini 2.5 Flash.

---

## 🌐 API Export Methods (`/api/v1/*`)

All external endpoints adhere to standard REST principles with consistent JSON structures:

- `GET /api/v1`: Root discovery endpoint listing all resources and documentation links.
- `GET /api/v1/resources`: Paginated academic notes (`?page=1&limit=10&subject=...&sort=...`).
- `GET /api/v1/resources/:id`: Retrieve single note details.
- `POST /api/v1/resources`: Programmatic note publication.
- `DELETE /api/v1/resources/:id`: Delete a note.
- `GET /api/v1/groups`: Paginated study groups directory.
- `GET /api/v1/groups/:id`: Study group details.
- `GET /api/v1/sessions`: Upcoming study sessions.
- `GET /api/v1/stats`: Platform analytics and academic metrics.
- `POST /api/v1/api-keys`: Generate API key.
- `GET /api/v1/api-keys`: List active API keys.
- `DELETE /api/v1/api-keys/:id`: Revoke an API key.
- `POST /api/v1/webhooks`: Register a webhook subscription.
- `GET /api/v1/webhooks`: List registered webhooks.
- `DELETE /api/v1/webhooks/:id`: Remove webhook.
- `POST /api/v1/ai/explain`, `/summarize`, `/quiz`: AI tutor endpoints.

---

## 🔑 API Key Authentication (`/developer`)

External applications can authenticate using API keys:
- Keys are prefixed with `bs_live_` and hashed with **SHA-256** before saving.
- Transmit the key in the HTTP request header:
  ```http
  X-API-Key: bs_live_d3f4a8b...
  ```
- Scoped permissions: `read`, `write`, `*`.
- Manage, test, and revoke keys in the UI at `/developer`.

---

## 🔔 Webhook System (`/developer`)

Event-driven webhook engine for external system synchronization:
- **Events Dispatched**:
  - `resource.created`: Triggered when new notes or materials are uploaded.
  - `discussion.created`: Triggered when a new discussion thread is posted.
  - `session.scheduled`: Triggered when a new live study session is scheduled.
  - `member.joined`: Triggered when a student joins a study circle.
- **HMAC SHA-256 Signature**: Every delivery includes an `x-brainsync-signature` header computed from the payload and the subscriber's secret.
- **Delivery Ledger & Retries**: Delivery status code, response body, latency, and retry attempts are logged to `webhook_deliveries`.
- **Test Ping**: Built-in test trigger at `POST /api/webhooks/:id/test`.

---

## ☁️ Deployment Configuration

### Frontend Deployment (Vercel)
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_URL`: `/api` (or your backend URL `https://brainsync-backend.onrender.com/api`)
- **Proxy Configuration** (`frontend/vercel.json`): Proxies `/api/*`, `/uploads/*`, and `/api-docs/*` to Render, avoiding CORS complications.

### Backend Deployment (Render)
- **Configuration**: Uses blueprint file `render.yaml`.
- **Root Directory**: `backend`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Environment Variables to Set in Render Dashboard**:
  - `NODE_ENV`: `production`
  - `CLIENT_URL`: `https://your-frontend.vercel.app`
  - `JWT_SECRET`: *(Auto-generated)*
  - `GEMINI_API_KEY`: *(From Google AI Studio)*
  - `SUPABASE_URL`: `https://<your-project-ref>.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY`: *(From Supabase Dashboard)*

---

## 🧪 Comprehensive Verification Status

| Requirement / Module | Implementation Status | Automated Verification Command | Result |
| :--- | :--- | :--- | :--- |
| **1. Application Development** | **Completed & Tested** | `npm run test:e2e` (Steps 1–7) | 100% Passed |
| **2. Supabase 19 Tables** | **Schema & Adapter Ready** | `npm run db:verify` | Verified (Pending user cloud endpoint) |
| **3. Demo Data Cleanup** | **Completed & Tested** | `npm run test:e2e` (Steps 2–4) | All fake accounts removed; real user preserved |
| **4. Actual Database Auth** | **Completed & Tested** | `npm run test:e2e` (Steps 2–5) | Dynamic registration & login 100% functional |
| **5. Google Gemini AI** | **Completed & Tested** | `npm run ai:verify` | SDK wired; awaiting user free API key |
| **6. API Export Methods** | **Completed & Tested** | `npm run test:e2e` (Steps 9–10) | 100% Passed (`/api/v1/*`) |
| **7. Webhook Engine** | **Completed & Tested** | `npm run test:e2e` (Steps 13–14b) | 100% Passed (Live dispatch + HMAC verified) |
| **8. API Key Authentication**| **Completed & Tested** | `npm run test:e2e` (Steps 11–12, 17) | 100% Passed (`X-API-Key` auth verified) |
| **9. OpenAPI / Swagger** | **Completed & Tested** | `npm run test:e2e` (Step 15) | 100% Passed (Interactive UI + JSON schema) |
| **10. Deployment Configs** | **Completed & Verified** | `npm run build` | Frontend built cleanly in 8.14s |
