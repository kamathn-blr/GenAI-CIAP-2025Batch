# CIA-P Practical Project Report

**Student:** B PAVAMAN | **USN:** 2102508450
**Project title:** Important Information Notifier (IIN) — AI-Powered Reminder Assistant

**Objective:** To build and deploy an application that turns natural-language instructions into reminders, notes, and calendar events, and exposes its functionality securely to other applications.

**Tools and technologies:** Next.js, TypeScript, Gemini API, Upstash Redis, Telegram Bot API, WhatsApp Cloud API, Google Calendar API, and Render hosting.

**Implementation:** Users enter a request such as “Remind me tomorrow at 8 AM to submit my assignment.” The server sends the request to Gemini for structured JSON interpretation and validates the result. A built-in parser keeps basic commands available when Gemini credentials are not configured. Reminders and notes are stored in Redis when configured. Google OAuth supports reading and creating calendar events; Telegram and WhatsApp integrations support notification delivery when their credentials and webhook settings are configured.

**External API and webhooks:** Versioned `/api/v1` endpoints provide authenticated command, reminder, and note operations. External requests use a server-side API key, Zod validation, JSON responses, and documented HTTP status codes. Webhook subscriptions receive signed JSON events for reminder, note, and command updates. Telegram and WhatsApp provider callbacks are also validated. The scheduler endpoint is protected by a separate cron secret.

**Deployment and security:** The application deployment is at `https://gen-ai-2-l3x4.onrender.com`. API credentials are configured through environment variables and are not included in source code. HTTPS, OAuth state validation, webhook signature checks, request validation, and API-key authentication protect integrations.

**Conclusion:** IIN demonstrates a practical GenAI application with structured AI output, persistent information management, third-party integrations, authenticated APIs, and event webhooks. It can be iteratively improved using faculty feedback.
