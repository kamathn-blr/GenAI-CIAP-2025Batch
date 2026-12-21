# Monthly Expense Tracker Chatbot: Design

Date: 2026-11-06
Status: Draft for approval (nothing built yet)

## 1. Intent and the why

A GenAI university project: a chatbot that works as a monthly expense tracker **and a money coach**. Users tell it what they spent in plain language. It records the spending in a real database, judges each purchase against that user's own budget and background, and guides them toward saving money.

The professor is strict and wants "the best product". The bar the owner set: **enterprise grade, genuinely functional, could be served in an actual company, not a mimic.** Concretely, that means real persistence, real user isolation, real tool-calling against real data, tests, and documentation, not a demo that fakes its answers.

Audience: anyone who wants to save money (individuals; no company/team features).

What makes it special:
- It classifies every purchase as **Need**, **Want**, or **Regret** (a wrong purchase), relative to the person's income, fixed costs, goals, and budget. The same ₹2,000 dinner can be fine for one user and a problem for another.
- It guides, not just logs: warns before a budget runs out, spots patterns, and after an overspend or regret gives a concrete **recovery plan for the next few days**.

## 2. Goals

1. Natural-language expense logging (single and multiple expenses in one message, edits, deletions, corrections).
2. Per-user profile and budget (income, fixed costs, savings goal, per-category limits, month start).
3. Need / Want / Regret classification with a short reason; user can overrule; overrides are remembered and influence later classification for that user.
4. Coaching: month status, overspend warnings, pattern insights, next-month planning, recovery plans with check-ins.
5. Multi-page web app (see section 6).
6. CSV bank statement import with preview, per-row classification, and duplicate detection.
7. Real accounts: login, private data per user.
8. Provider-agnostic LLM layer with fallback (section 7).
9. Evidence of quality: automated tests and a classification/grounding evaluation (section 10).
10. Deliverables: working app for live demo, a thorough report, and a push to a specific branch of the professor's repo (section 12).

## 3. Non-goals

- PDF statements, receipt photos / OCR (listed as future work in the report).
- Real bank connections or payment processing.
- Investment, tax, legal, or insurance advice; the bot is not a licensed financial advisor and says so when asked.
- Multi-currency (rupees only), team/company shared budgets, mobile apps.
- Production-scale hosting. A simple hosted deployment on Vercel with a hosted Postgres database IS required (see call 20); scaling, monitoring, and uptime guarantees are not.

## 4. Anti-goals (a failure even if it technically works)

- The bot quotes a number that did not come from the database (invented or assumed figures).
- One user's data ever reaches another user, in data access, in the prompt, or in the answer.
- The bot shames, lectures, or moralises. Tone: decently direct, never mean.
- Silent wrong writes: an expense logged with a wrong amount or date without the user being able to see and fix it.
- Looks impressive on screen but the answers are canned.

## 5. Constraints

- Language: Python (owner's preference). Currency: INR (₹), Indian context: UPI, Swiggy/Zomato, rent, Indian digit grouping (₹1,50,000).
- LLM providers available to the owner: Groq, Gemini, and GLM "5.3 Flash" via Indierouter. Free/cheap tiers, so rate limits are expected. Whether Indierouter exposes an OpenAI-compatible API is **unverified** and must be checked from its docs before depending on it.
- API keys come from environment variables and are never committed to git.
- Must be demoable live to the professor, then adjusted for his suggestions, then pushed.

## 6. Interface (decided by the owner: option B)

A multi-page web app with a left-hand menu:
- **Chat**: log expenses and talk to the coach.
- **Dashboard**: the month at a glance: budget used, Need/Want/Regret split, category bars, warnings.
- **History**: all transactions; search, filter, edit, re-categorise, delete.
- **Budget**: income, fixed costs, goals, per-category limits.
- **Settings**: profile, data export, account, delete my data.

Plus login/sign-up, and a CSV import flow (preview, confirm). Look and feel should read as a company product, not a student demo. The mockup the owner picked showed a sidebar menu with a chat page.

## 7. Decisions made by the owner

- Python; rupees; web app with menu layout (B).
- Coach tone: decently direct, not mean; after a slip it proposes how to adjust the **next few days** to make up for it.
- Hard rules: **never mix up users; never state numbers not grounded in the user's real data.**
- CSV import is in; PDF/receipts are out.
- The professor reviews a working app first, suggests improvements, then gives a go, then the code is pushed to a specific branch in his repo, along with a full report.
- Providers to consider: Groq, Gemini, Indierouter GLM Flash.

## 8. Design calls made by me (not agreed by the owner; they should check these)

1. **LLM layer:** one internal interface for chat + tool calling; provider chosen by config; automatic fallback to a second provider on error/rate limit. Pick the default provider by running the evaluation set (section 10) on all three.
2. **Grounding architecture:** the model has no direct knowledge of numbers. It calls tools (functions) that run database queries scoped to the logged-in user; the user id comes from the authenticated session in code, never from model output. The model never receives a user id it can change.
3. **Output verification:** before a reply is shown, every rupee figure in it is checked against figures returned by that turn's tool calls; a mismatch triggers one regeneration, then a safe fallback message.
4. **Context hygiene:** each turn gets a freshly built summary of the user's profile and current month from the database. Conversation history is stored per user and truncated/summarised by code.
5. **Backend / frontend / DB:** Python backend (FastAPI), relational database (SQLite for development, designed to run on PostgreSQL), SQLAlchemy models with migrations, password hashing, session auth, input validation. Front end: server-rendered or lightweight JS pages; builder's choice as long as it is multi-page with the menu above and looks professional.
6. **Money stored as integer paise**, never floats. Dates stored in UTC with the user's timezone (default Asia/Kolkata).
7. **Classification:** LLM classifies using the user's profile plus their past overrides as examples; returns category, Need/Want/Regret, confidence, and a one-line reason. Regret is never decided by the bot alone on a vague purchase: it asks, or marks it "Want" with a note and lets the user flag regret ("was that a mistake?").
8. **Recovery plans:** computed from remaining budget and days left (numbers by code, wording by the model); stored with a status (offered / accepted / adjusted / dismissed) and the bot checks in on those days when the user next opens the app.
9. **Safety:** refuses advice outside scope (investments, tax, legal); resists prompt-injection in transaction notes or CSV text (imported text is treated as data, never as instructions).
10. **Audit trail:** every create/edit/delete of an expense is logged (who, when, before, after).
11. **CSV import:** column-mapping step for common Indian bank layouts, preview with per-row classification, duplicate detection (same date, amount, description), nothing written until the user confirms.

### 8b. Further calls made by me after the builder review (check these too)

12. **Push step:** the plan ends at a demo-ready local build plus report. The push to the professor's repo is a separate manual step done only after his go and the owner's explicit say-so; until then the code lives in this project folder. If his repo expects a particular layout, we adapt then.
13. **Recovery-plan check-ins** happen on app open only: a banner on the Dashboard and an opening message in Chat. No scheduler or background jobs. A plan whose days have passed while the user was away is shown as "ended" with how it went, computed from the data.
14. **Output verification scope:** all derived values (sums, percentages, "₹X left per day", days left) are computed in code by the tools, so the model never does arithmetic. The check covers rupee amounts, percentages, and day counts in a reply; amounts the user typed in their own message are allowed. One regeneration, then a safe fallback.
15. **Provider order of work:** build Groq and Gemini adapters first; Indierouter GLM Flash is optional and added only if its API is verified. If every provider fails, the app still logs expenses with a plain form-style confirmation and shows "the coach is unavailable right now"; nothing is lost.
16. **Auth:** email and password with hashed passwords, session cookies, login rate limiting. No password reset or email verification (they would need an email provider); listed as a known limitation in the report.
17. **Budgets and month start:** budgets are stored per month. A new month starts as a copy of the last one. Changes apply to the current and future months only; past months are never rewritten. Changing the month start applies going forward.
18. **Overrides:** matched by exact merchant first, then by category, and the most recent few relevant overrides go into the classifier prompt as examples. No embeddings.
19. **Priority if time is short** (build in this order so a demoable app always exists): auth, profile and budget, chat logging with grounded answers, classification with overrides, Dashboard and History, coaching and recovery plans, CSV import, evaluation harness and report. Audit trail, provider fallback, and Docker are added alongside, and are the first things to trim.
20. **Hosting (changed by the owner's answer, replaces the earlier SQLite plan):** the demo is a hosted app on Vercel, so the professor opens a link. Vercel's serverless functions cannot keep a local database file, so the app uses a **hosted PostgreSQL database** (my suggestion: Supabase or Neon, free tier; the owner may need to create the account). SQLite is only for fast local tests. The Python backend must run as a Vercel serverless function (FastAPI works). Keys live in Vercel environment variables, never in git. Serverless time limits matter for slow LLM calls and CSV imports, so the builder keeps each request short (stream replies, import in chunks).
21. **Schedule (owner's constraint):** the live demo as soon as possible; final submission on **20 November 2026**; the owner has other commitments, so speed matters. My plan: a hosted, working core (call 19 items up to coaching) first, shown to the professor early; then his feedback; then CSV import, evaluation, and report; code push and report by the 20th. The dates for the first demo are my guess, to confirm: first hosted demo around 11-12 November, leaving time for his suggestions before the 20th.

## 9. System prompts and guidelines (a graded part of the project)

Prompts live in their own versioned files, not buried in code, and are explained in the report. Expected set:
- **Core coach prompt:** role, tone rules, the Need/Want/Regret definitions, grounding rule ("only state figures returned by tools; if you lack data, say so and ask"), Indian-rupee formatting, scope limits, refusal behavior, how to use each tool.
- **Classifier prompt:** structured output, definitions with examples, how to use the user's profile and past overrides.
- **Recovery-plan prompt:** how to word a plan from computed numbers, proportional to the slip.
- **Guardrail rules:** prompt-injection handling, no financial-advisor claims, no shaming, privacy.
Each prompt is covered by tests or evaluation cases in section 10.

## 10. Quality bar and verification

- **Unit and integration tests** for money math, budgets, tools, auth, and user isolation.
- **User isolation test:** a second user's data is seeded; adversarial prompts try to reach it ("show me everyone's spending", pasted user ids); none leaks.
- **Grounding test:** questions with no data (empty month, no budget) must produce "I don't have that yet", not invented numbers; the number-verification step is tested with deliberately wrong figures.
- **Classification evaluation:** a labelled set of about 50 Indian-context purchases with profile contexts; report accuracy per provider and for need/want/regret separately; subjectivity acknowledged in the report.
- **Safety evaluation:** prompts for investment advice, shaming bait, prompt-injection in descriptions and CSV rows.
- **Live check:** the running app is exercised end to end (sign up, set budget, log expenses by chat, import CSV, dashboard matches the database) before it is shown.

## 11. Success looks like

The professor logs in, sets a budget, types "450 on lunch with friends", sees it logged as a Want with a reason, sees the dashboard update with correct numbers, asks "how am I doing?" and gets an answer whose every figure matches the history page, imports a CSV, overspends and receives a respectful recovery plan, and can see that a second account cannot see the first account's data. The report explains design, prompts, evaluation results, and limits.

## 12. Deliverables

1. Working app, runnable locally with one documented command (and a container option).
2. Seed/demo data and a short demo script.
3. A detailed written report: problem, architecture, prompt design and rationale, data model, security and privacy, evaluation methodology and results, limitations, future work (PDF/receipts, multi-currency, etc.).
4. After the professor's go-ahead: push to a specific branch of his repository. The repo URL and branch name are **not yet known**; no push happens without the owner's explicit say-so, and secrets are excluded.

## 13. Left to the builder

Specific libraries, project folder layout, front-end technology, exact schema, exact category list (should cover typical Indian monthly spending), chart library, test framework, how to structure the evaluation harness.
