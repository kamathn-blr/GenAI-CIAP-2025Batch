# ⏱️ Universal Deadline Agent (Jameson)

[![Python 3.14](https://img.shields.io/badge/python-3.14-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![Google Gemini](https://img.shields.io/badge/AI-Google%20Gemini-4285F4.svg?logo=google)](https://ai.google.dev/)
[![Telegram Bot API](https://img.shields.io/badge/Telegram-Bot%20API-2CA5E0.svg?logo=telegram)](https://core.telegram.org/bots)
[![Tests Passing](https://img.shields.io/badge/tests-16%2F16%20passing-brightgreen.svg)](https://pytest.org)
[![Deploy on Render](https://img.shields.io/badge/Render-Deploy%20Ready-46E3B7.svg?logo=render)](https://render.com)

> **Autonomous AI agent that reads Telegram messages, attachments, and announcements, extracts deadlines using Gemini AI, syncs with Google Calendar, and enforces an escalating reminder ladder until the job is done.**

---

## 🌟 Architecture: One Brain, Autonomous Pipeline

```
Telegram (DMs & Group Chats) / Documents / Ingest
                      │
                      ▼
 1. Telegram Connector (4s Polling / Webhook)
                      │
                      ▼
 2. Normalization Engine (Converts to UnifiedMessage Schema)
                      │
                      ▼
 3. High-Recall Pre-Filter (Regex & Keywords in English + Hinglish; saves LLM tokens)
                      │
                      ▼
 4. Context Builder & PII Redactor (Thread context, sanitizes sensitive data)
                      │
                      ▼
 5. AI Extraction Engine (Gemini 3.5 Flash Lite + Local Smart Extractor fallback)
                      │
                      ▼
 6. Deterministic Decision Engine (Strict validation & past-date guard)
      ├─► Expired Date Guard: Rejects passed deadlines (creates & updates)
      ├─► Deduplication & Fuzzy Matching (Token similarity + SHA256 hashes)
      └─► Conflict Detection (Flags overlapping calendar tasks)
                      │
      ├───────────────┴───────────────┐
      ▼                               ▼
 7. Calendar Sync                8. Escalating Reminder Ladder
    - Google Calendar v3 REST API    - Imminent Alert (<30m instant alert)
    - Live Webcal / RFC-5545 .ics    - 3 Days -> 1 Day -> 3 Hours -> 30 Mins
                                     - Overdue +1h Nudge
                                     - Quiet Hours Support (e.g. 22:00-08:00)
                                      │
                                      ▼
                                9. Interactive Telegram Actions
                                   [ ✅ Mark Done ] [ ⏰ Snooze 2h ] [ 📅 Snooze 1d ]
```

---

## 🚀 Key Features

- **🤖 Autonomous Telegram Bot (`jameson`)**:
  - Connects to Telegram channels, private chats, and groups.
  - Live feedback reply with real due dates and calendar sync provider.
  - Interactive inline action buttons: **Mark Done**, **Snooze 2h**, and **Snooze 1d**.
- **🛡️ Deterministic Past-Date Guard**:
  - Blocks expired or past-time deadlines in both new messages and updates.
  - Sends immediate notification: `⏭️ Skipped (Deadline Already Passed)`.
- **⚡ Imminent Deadline Alerts**:
  - Tasks created within `<30 minutes` trigger an immediate `⚠️ Due Soon — X min left!` alert.
- **📅 Dual Calendar Architecture**:
  - Direct integration with **Google Calendar v3 API** (OAuth2 auto-refresh).
  - Built-in dynamic **RFC 5545 `.ics` Webcal feed** (`/v1/calendar/feed.ics`) for Apple Calendar, Outlook, and Google Calendar subscriptions.
- **🖤 Obsidian-Black Glassmorphism Web Dashboard**:
  - Real-time overview of active deadlines, review inbox, and audit logs.
  - Built-in **5-Stage Pipeline Simulator** for live message inspection.
- **🔒 Privacy & Security by Design**:
  - AES-256 token encryption at rest for all credentials.
  - Zero raw secrets committed (`.env` strictly git-ignored).
  - PII masking and one-click data erasure (`DELETE /v1/me/data`).

---

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| **Backend** | Python 3.14, FastAPI, Uvicorn, Pydantic v2 |
| **Database & ORM** | SQLAlchemy, SQLite (Dev) / PostgreSQL (Prod) |
| **AI / LLM** | Google Gemini API (`gemini-3.5-flash-lite`), Local Smart Extractor |
| **Date Parsing** | `dateparser`, `python-dateutil`, custom contextual scoring |
| **Messaging** | Official Telegram Bot API (HTTPX polling & webhook) |
| **Frontend** | Pure Glassmorphism HTML5/CSS3 + Vanilla JS, JetBrains Mono & Inter typography |
| **Deployment** | Render Blueprint (`render.yaml`), Docker-ready |

---

## 🏃 Quick Start (Local Setup)

### 1. Clone & Environment Setup
```bash
git clone https://github.com/RUPESHSPARCHANI/jameson.git
cd jameson
python -m venv .venv
```

Activate environment:
- **Windows (PowerShell)**: `.\.venv\Scripts\Activate.ps1`
- **Linux/macOS**: `source .venv/bin/activate`

Install dependencies:
```bash
pip install -r requirements.txt
```

### 2. Configure Secrets
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Configure your variables in `.env`:
```ini
GEMINI_API_KEY=your_gemini_api_key_here
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_CHAT_ID=your_telegram_chat_id_here
```

### 3. Start the Agent
```bash
uvicorn app.main:app --reload --port 8000
```
Visit the Obsidian Dashboard at: **http://localhost:8000**

---

## 🧪 Automated Testing

UDA includes a comprehensive 16-test suite verifying the AI extractor, security, decision engine, past-date guards, and full pipeline:

```bash
pytest -v
```

**Status**: `16 passed in ~30s` ✅

---

## 🌐 Deploy to Render

This repository contains a production-ready `render.yaml` blueprint.

1. Push this repo to your GitHub account.
2. Sign in to [Render Dashboard](https://dashboard.render.com/).
3. Click **New +** $\rightarrow$ **Blueprint** $\rightarrow$ select your `jameson` repository.
4. Supply your secret environment variables:
   - `GEMINI_API_KEY`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
5. Render will automatically build and deploy your Universal Deadline Agent!

---

## 📜 License

MIT License. Built for seamless autonomous productivity.
