# CIA-P report notes

- **Problem:** Students need one reliable place to find college information and request help; staff need consistent ticket intake and triage.
- **Objectives:** Ground answers in published college information, route support tickets, and expose secure APIs and webhooks.
- **Architecture:** Next.js App Router and TypeScript on Vercel; Prisma ORM with hosted PostgreSQL; server-side Gemini integration; signed cookie sessions for web users.
- **APIs:** Versioned JSON REST endpoints for chat, knowledge base, departments/programs/calendar/contacts, tickets, API keys and webhook subscriptions/delivery logs.
- **Generative AI:** Gemini provides context-grounded answers, structured ticket triage, reply drafts and FAQ extraction. Zod checks all model output; ticket creation continues with a FAILED status if triage fails.
- **Security:** Secrets are environment variables; API-key secrets are SHA-256 hashed; scope checks, HMAC-signed webhooks, input limits, Zod validation and httpOnly JWT session cookies are used.
- **Testing:** Vitest covers API key generation/hash verification and webhook HMAC verification. Run `npm run lint`, `npm run type-check`, `npm test`, and `npm run build`.
- **Results:** Seed contains six departments, twelve undergraduate programs, campus service information, 30 FAQs, contacts, academic dates and sample student tickets.
- **Limitations/future scope:** Free-tier quotas, basic keyword retrieval and per-instance rate limiting; add shared rate limiting, richer search, analytics and accessibility/usability evaluation.
