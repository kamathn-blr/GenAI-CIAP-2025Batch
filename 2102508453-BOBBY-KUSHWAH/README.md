# 🏛️ CampusFix - College Maintenance Complaint and Tracking System

An enterprise-grade, full-stack campus infrastructure maintenance operations and complaint tracking platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (PostgreSQL + Auth + Storage)**, and **Google Gemini AI**.

---

## 🌟 Key Features by Role

### 👨‍🎓 1. Student Portal
* **Registration & Authentication**: Student onboarding with college email, roll number, and department.
* **Smart Complaint Submission**:
  * 7 infrastructure categories: *Electrical, Plumbing, Furniture, Cleaning, Internet, Classroom Equipment, Other*.
  * Location picker: *Building, Block, Floor, and Room number*.
  * Photographic evidence attachment via **Supabase Storage**.
  * **Google Gemini AI Triage**: Real-time auto-detection of issue category, urgency score, and recommended solutions.
* **Live Complaint Tracking**:
  * Visual vertical progression timeline with timestamped status changes.
  * Real-time notifications when maintenance technicians update work orders.
  * View diagnostic notes and technician arrival remarks.

### 👷‍♂️ 2. Maintenance Staff Portal
* **Secure Staff Workspace**: Field queue tailored by specialization (Electrical, Plumbing, IT).
* **Work Order Queue**: Filter complaints by Category, Urgency Priority, and Status.
* **One-Click Task Actions**:
  * "Accept & Start Work" (transitions *Pending/Assigned* $\rightarrow$ *In Progress*).
  * "Mark as Resolved" with completion verification notes.
* **Diagnostic History**: Log replacement parts, electrical loads tested, or repair methods.

### 🛡️ 3. Administrator Console
* **Executive Dashboard & KPIs**: Campus-wide metrics, active complaints, resolved percentage, and Average SLA Turnaround.
* **Visual Analytics & Fault Distribution**:
  * Category fault density chart.
  * Severity priority distribution.
  * Building location breakdown.
* **Technician Dispatch System**: 1-click modal to assign or reassign tickets to specific staff members.
* **Priority Override**: Manually adjust ticket urgency based on physical inspection.
* **Audit CSV Export**: Download filtered complaint reports with 1 click.

### 🤖 4. Google Gemini AI Triage Engine
* Server-side route handler using the official `@google/genai` SDK and model `gemini-3.8-flash` (with automatic `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` fallbacks).
* Automatically infers maintenance category, assigns priority (*Low, Medium, High, Critical*), generates a concise summary, and recommends step-by-step repair workflows.
* Advisory review mode: Suggestions are displayed to technicians and administrators for review before acceptance.

### 🔌 5. Developer REST API & Webhooks
* **API Key Authentication**: Authenticates external clients via Bearer token with SHA-256 one-way hashing.
* **REST Endpoints**: CRUD operations for complaints, status transitions, technician assignments, and analytics.
* **Real-time Webhook Dispatcher**: Dispatches cryptographically signed JSON payloads with **HMAC SHA-256** signatures (`X-Webhook-Signature`).
* **SSRF Protection**: Prevents Server-Side Request Forgery by denying cloud metadata endpoints everywhere and loopback/private subnets in production.

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 14 (App Router, Server Components & Route Handlers) |
| **Language** | TypeScript (Strict Typing) |
| **Styling** | Tailwind CSS + Lucide React Icons |
| **Database & Auth** | Supabase (PostgreSQL with Row Level Security, Auth, Storage) |
| **AI Intelligence** | Google Gemini API (`@google/genai`, `gemini-3.8-flash`) |
| **Security** | SHA-256 API Key Hashing, HMAC SHA-256 Webhooks, SSRF Protection |
| **Deployment** | Vercel (Edge-ready full-stack serverless) |

---

## 📂 Project Folder Structure

```
z:\gen-ai\
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx                  # Role-aware login page
│   │   │   └── register/page.tsx               # Student registration page
│   │   ├── student/
│   │   │   ├── page.tsx                        # Student dashboard
│   │   │   ├── new/page.tsx                    # Submit complaint with Gemini AI & photo upload
│   │   │   └── complaints/
│   │   │       ├── page.tsx                    # My complaints (Grid / Table view)
│   │   │       └── [id]/page.tsx               # Full tracking details & timeline view
│   │   ├── staff/
│   │   │   ├── page.tsx                        # Maintenance staff dashboard
│   │   │   └── assigned/page.tsx               # Work orders queue & update modal
│   │   ├── admin/
│   │   │   ├── page.tsx                        # Admin KPI overview & charts
│   │   │   ├── complaints/page.tsx             # Master dispatch table & assignment modal
│   │   │   ├── users/page.tsx                  # User management directory
│   │   │   ├── reports/page.tsx                # Facility analytics & CSV audit export
│   │   │   └── developers/page.tsx             # API Keys, Webhooks & Delivery Logs console
│   │   ├── api/
│   │   │   ├── ai/
│   │   │   │   ├── analyze-complaint/route.ts  # Internal server Gemini AI triage
│   │   │   │   └── analyze/route.ts            # External authenticated AI endpoint
│   │   │   ├── complaints/
│   │   │   │   ├── route.ts                    # GET & POST complaints
│   │   │   │   └── [id]/
│   │   │   │       ├── route.ts                # GET single complaint
│   │   │   │       ├── status/route.ts         # PATCH complaint status & fire webhook
│   │   │   │       └── assign/route.ts         # POST assign staff & fire webhook
│   │   │   ├── analytics/route.ts              # GET campus metrics & SLAs
│   │   │   ├── db-check/route.ts               # Database health & RLS inspection
│   │   │   ├── internal/sync/route.ts          # Frontend-to-API & webhook synchronization
│   │   │   ├── keys/                           # API Key generation & revocation endpoints
│   │   │   └── webhooks/
│   │   │       ├── manage/route.ts             # Admin webhook management & test trigger
│   │   │       ├── subscribe/route.ts          # POST/GET external webhook subscriptions
│   │   │       └── test-receiver/route.ts      # HMAC verification test receiver
│   │   ├── layout.tsx                          # Root layout with AppProvider
│   │   ├── page.tsx                            # Public landing page with instant tracker
│   │   └── globals.css                         # Tailwind CSS directives
│   ├── components/
│   │   ├── ui/                                 # Badge, StatsCard, RoleSwitcherBar
│   │   ├── layout/                             # Sidebar, Navbar, DashboardLayout
│   │   ├── complaints/                         # ComplaintCard, ComplaintFilterBar, ComplaintTimeline
│   │   └── ai/                                 # AiAssistantModal (Gemini Assistant)
│   ├── context/
│   │   └── AppContext.tsx                      # Unified state, notifications & Supabase sync
│   ├── lib/
│   │   ├── supabase/                           # client.ts, server.ts, admin.ts, storage.ts, complaints.ts
│   │   ├── db-service.ts                       # Server-side Supabase & fallback data access layer
│   │   ├── gemini.ts                           # Google Gen AI client & fallback rule engine
│   │   ├── api-auth.ts                         # Bearer token validator & SHA-256 hasher
│   │   ├── api-store.ts                        # Shared fallback state for REST routes
│   │   ├── validations.ts                      # Zod request & payload validation schemas
│   │   ├── webhooks.ts                         # HMAC signer, dispatcher & SSRF validator
│   │   └── utils.ts                            # Tailwind class merge & date formatters
│   ├── types/
│   │   └── index.ts                            # TypeScript models & enums
│   └── middleware.ts                           # Supabase SSR session & RBAC route guard
├── supabase/
│   ├── schema.sql                              # 8 tables, sequences, RLS policies & triggers
│   └── seed.sql                                # Sample demo seed records
├── API_DOCUMENTATION.md                        # Full REST API & Webhooks reference
├── .env.example                                # Environment variable documentation template
├── .gitignore                                  # Git secrets and artifacts exclusion
└── package.json
```

---

## ⚡ Quick Start: Running Locally

### 1. Prerequisites
* Node.js v18.0.0 or higher
* npm or pnpm

### 2. Installation
```bash
cd z:\gen-ai
npm install
```

### 3. Environment Setup
Copy the example environment template:
```bash
cp .env.example .env.local
```
Add your Supabase and Google Gemini keys to `.env.local`:
```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
GEMINI_API_KEY=your-gemini-api-key
```

### 4. Run Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 👥 Pre-Seeded Auth & Demonstration Accounts

All 3 role presets on `/login` exist as real Supabase Auth accounts (default password `password123`), and the **Demo Role Switcher Bar** also lets you preview views rapidly:

| Role | Name | Email | Focus Area |
| :--- | :--- | :--- | :--- |
| **Student** | Aarav Sharma (`CS2024001`) | `aarav.sharma@college.edu` | File & track complaints, upload photos |
| **Maintenance Staff** | Suresh Nair | `suresh.nair@staff.college.edu` | Accept assigned tickets, resolve, add remarks |
| **Administrator** | Dr. Ananya Sen | `ananya.sen@college.edu` | Dispatch staff, view metrics, export CSV |

---

## 🌐 Complete Vercel Production Deployment Guide

### Step 1: GitHub Repository (`hih634789-eng`)
Your code is already pushed to `https://github.com/hih634789-eng/campusfix-maintenance-system` (`master` branch). `.gitignore` excludes `.env.local`, `.vercel`, and `supabase/.temp/` so no secrets are ever pushed.
```bash
git push -u origin master
```

### Step 2: Supabase Cloud Setup (`buaxhgopkqqbksimlcoj`)
Your database schema (`supabase/schema.sql`), RLS policies, `complaint-images` storage bucket, and Auth triggers are already applied.
For production deployment, in the **Supabase Dashboard → Authentication → URL Configuration**:
* Set **Site URL** to `https://your-app.vercel.app`
* Add `https://your-app.vercel.app/**` to **Redirect URLs**

### Step 3: Deploy on Vercel
1. Log in to [Vercel](https://vercel.com) (using GitHub `hih634789-eng`) and click **Add New... → Project**, then import **`campusfix-maintenance-system`** (or run `npx vercel login` and `npx vercel --prod` from CLI).
2. In **Project Settings → Environment Variables**, add:
   * `NEXT_PUBLIC_APP_URL`: `https://your-app.vercel.app`
   * `NEXT_PUBLIC_SUPABASE_URL`: `https://buaxhgopkqqbksimlcoj.supabase.co`
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY`: *(Supabase anon public key)*
   * `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: *(Supabase publishable key)*
   * `SUPABASE_SERVICE_ROLE_KEY`: *(Server-only secret)*
   * `GEMINI_API_KEY`: *(Server-only secret)*
3. Click **Deploy** (Vercel uses `vercel.json` + `npm run build` automatically) and verify `/api/db-check` on your live URL.

---

## 📸 Screenshots & UI Layout Placeholders

### 1. Landing Page & Quick Ticket Tracker
```text
+------------------------------------------------------------------------------------+
|  [Logo] CampusFix                  [Sign In]  [Student Sign Up]                   |
|------------------------------------------------------------------------------------|
|              Smarter Campus Maintenance & Real-Time Tracking                       |
|           [ Student Portal ]   [ Staff Portal ]   [ Admin Console ]                |
|                                                                                    |
|       +--------------------------------------------------------------------+       |
|       | [Search] Enter Ticket Number: CMP-2026-101         [Track Status]  |       |
|       +--------------------------------------------------------------------+       |
+------------------------------------------------------------------------------------+
```

### 2. Student Complaint Submission with Google Gemini AI Triage
```text
+------------------------------------------------------------------------------------+
|  1. Select Category: [ Electrical ] [ Plumbing ] [ Furniture ] [ IT ] ...          |
|  2. Location: Building: [ CV Raman Block ] Floor: [ 2nd ] Room: [ Lab 204 ]        |
|  3. Issue Description: "Wall switchboard sparking and emitting smoke"             |
|                                                                                    |
|  +------------------------------------------------------------------------------+  |
|  | Google Gemini AI Assistant: [ Electrical ] [ Critical Priority ]             |  |
|  | Solution: Isolate sub-distribution breaker MCB immediately.                 |  |
|  | [ Apply Suggestions to Form ]                                                |  |
|  +------------------------------------------------------------------------------+  |
+------------------------------------------------------------------------------------+
```

### 3. Administrator Dispatch Board & Analytics
```text
+------------------------------------------------------------------------------------+
|  [Total: 7]        [Pending: 2]        [In Progress: 2]        [Resolved: 3]       |
|------------------------------------------------------------------------------------|
|  Ticket #     Category     Priority     Status       Technician       Action       |
|  CMP-2026-101 Plumbing     High         Resolved     Suresh Nair      [Timeline]   |
|  CMP-2026-102 Electrical   Critical     In Progress  Ramesh Kumar     [Timeline]   |
|  CMP-2026-103 Furniture    Medium       Pending      [+ Assign Staff] [Dispatch]   |
+------------------------------------------------------------------------------------+
```

---

## 📄 License
Developed for Academic Evaluation & College Demonstration. Released under the MIT License.
