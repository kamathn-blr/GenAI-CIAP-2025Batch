# Summora AI – Turn Documents Into Knowledge 🚀

> **College Project:** Generative AI Applications (BTIN337) – Individual CIA-P Project  
> **Application:** Summora AI – AI-Powered Notes and Document Summarisation Assistant

Summora AI is a production-grade SaaS application designed to transform complex textbooks, research papers, and lecture notes into actionable intelligence. Built with **Next.js (App Router)**, **Google Gemini API**, **Supabase PostgreSQL & Storage**, and **Tailwind CSS**.

---

## 🌟 Key Features

1. **Multi-Format Document Ingestion:**
   - Client-side drag-and-drop & server-side streaming extraction for **PDF**, **DOCX**, and **TXT** files.
   - Text chunking engine for processing long documents without token limit overflow.
   - Corrupted file, password protection, and OCR fallback detection.

2. **AI Summarisation Engine (10 Modes):**
   - ⚡ Quick Summary (Executive Brief)
   - 📖 Detailed Summary (Full multi-paragraph synthesis)
   - 🎯 Bullet Point Summary
   - 📑 Section-wise Summary
   - 🔑 Important Keywords Glossary
   - 💡 Key Concepts Breakdown
   - 📐 Important Definitions Index
   - ✅ Action Items Checklist
   - 🎓 Study and Revision Notes
   - ❓ Frequently Asked Questions
   - Configurable difficulty (*Beginner, Intermediate, Advanced*), length (*Short, Medium, Long*), and language (*English, Spanish, French, German, Hindi, etc.*).

3. **AI Document Assistant:**
   - Interactive Q&A chat grounded strictly in your document.
   - Hallucination suppression: explicitly responds with lack of information if not mentioned in the source text.
   - Prompt-injection shielding to treat all document contents as passive data.

4. **Active Study Tools:**
   - **MCQ Generator:** Automatic generation of 4-option questions with immediate grading, score breakdown, and factual explanations.
   - **Interactive Flashcards:** 3D flip-card deck with active recall hints and deck shuffling.

5. **Notes Workspace:**
   - Full-featured notes editor with folders, searchable tags, and real-time synchronization with Supabase.
   - One-click transfer from generated AI summaries into notes.
   - Export to Markdown (`.md`) and Plain Text (`.txt`).

6. **Developer REST API (v1.0):**
   - Public programmatic endpoints under `/api/v1/`:
     - `POST /api/v1/summarize`
     - `POST /api/v1/documents`
     - `GET /api/v1/documents`
     - `GET /api/v1/documents/:id`
     - `POST /api/v1/ask`
     - `POST /api/v1/generate`
     - `POST /api/v1/jobs` & `GET /api/v1/jobs/:id` (Asynchronous Job Polling)
   - Bearer API key authentication with constant-time cryptographic hash verification.
   - Rate limiting (60 req/min per key) and audit logging.

7. **HMAC-SHA256 Webhook Dispatcher:**
   - Real-time HTTP POST notifications on events (`document.uploaded`, `summary.completed`, `summary.failed`, `note.created`, `job.completed`).
   - Server-Side Request Forgery (SSRF) protection blocking local and private IP addresses.
   - Cryptographic payload signing via `X-Summora-Signature`.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons |
| **Backend** | Next.js Route Handlers, Server-Side Service Architecture |
| **AI Engine** | Google Gemini API (`@google/generative-ai`), Model Configurable |
| **Database & Auth** | Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS) |
| **Storage** | Supabase Storage (`documents` bucket) |
| **Document Processing** | `pdf-parse`, `mammoth`, Native UTF-8 Text Engine |
| **Security** | Crypto HMAC-SHA256, Timing-safe comparisons, SSRF filters |

---

## ⚙️ Environment Variables

Create a `.env.local` file in the project root based on `.env.example`:

```env
# Google Gemini API
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-1.5-flash

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# App Base URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Secrets for Developer Features
API_KEY_HASH_SECRET=your_random_secret_salt_for_api_keys
WEBHOOK_SIGNING_SECRET=your_random_signing_secret_for_webhooks
```

---

## 🗄️ Supabase Setup & Database Migration

1. Create a free project at [Supabase](https://supabase.com).
2. Navigate to **SQL Editor** in your Supabase dashboard.
3. Open `supabase/migrations/0001_initial_schema.sql` and run the entire SQL script.
   - This creates all 14 tables: `profiles`, `documents`, `summaries`, `notes`, `folders`, `chat_sessions`, `chat_messages`, `flashcards`, `mcq_sets`, `api_keys`, `api_usage_logs`, `webhooks`, `webhook_logs`, and `summarization_jobs`.
   - Enables Row Level Security (RLS) on all tables ensuring users can only read and write their own records.
   - Sets up the `documents` storage bucket with isolation policies.

---

## 🚀 Local Development

1. **Clone repository and install dependencies:**
   ```bash
   npm install
   ```

2. **Run database migrations** (see Supabase Setup above).

3. **Start local development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Run Automated Test Suite:**
   ```bash
   node --test tests/*.test.ts
   ```

---

## ☁️ Deployment on Vercel

1. Push your repository to GitHub.
2. Go to [Vercel](https://vercel.com) and import the Summora AI repository.
3. In **Project Settings -> Environment Variables**, add:
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (e.g. `gemini-1.5-flash`)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` (set to your Vercel URL, e.g. `https://summora-ai.vercel.app`)
   - `API_KEY_HASH_SECRET`
   - `WEBHOOK_SIGNING_SECRET`
4. Deploy! Vercel will automatically build the Next.js App Router application.

---

## 🧪 Testing

The repository includes comprehensive automated tests covering:
- **API Key Crypto:** Key prefixing, HMAC-SHA256 hashing, timing-safe equality.
- **Webhook Security:** Webhook secret generation, signature generation, SSRF URL blocking.
- **Document Processing:** MIME type validation, file size limits, text extraction, empty file rejection.
- **Gemini Architecture:** Document chunking with overlap, prompt sanitization.
- **REST Status Codes:** OpenAPI contract validation.

Run tests anytime with:
```bash
node --test tests/*.test.ts
```

---

## 📜 License & Academic Integrity
Individual Project for Generative AI Applications (BTIN337). Built with clean architecture, strict security practices, and full-stack integration.
