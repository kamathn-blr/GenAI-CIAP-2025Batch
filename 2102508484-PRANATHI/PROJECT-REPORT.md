# One-page handwritten report — content guide

**Project Title:** RouteSutra AI — Public Transport Route & Fare Planner

**Objective:** To design a user-friendly AI-powered application that compares public transport journey strategies and provides estimated fare, travel-time and sustainability insights to help users make informed travel decisions.

**Technologies Used:** Next.js, React, TypeScript, Google Gemini API, REST API, JSON, API-key authentication, webhooks, Vercel.

**Working:** The user enters origin, destination, travel preference and passenger count. The application generates three illustrative route strategies (metro-first, direct bus and mixed-mode), compares estimated time, fare and emissions, and recommends a suitable option. Gemini is integrated directly through a server-side REST API call to generate a natural-language summary and contextual tips. If the AI service is unavailable, a fallback estimator keeps the application functional.

**API & Security:** The project provides `/api/plan` and authenticated `/api/v1/plan` endpoints. External requests use an `X-API-Key` header. Webhook endpoints validate HTTPS URLs and deliver a sample JSON event with an HMAC-SHA256 signature. Secrets are stored in environment variables.

**Outcome:** A responsive web application with AI-assisted route explanations, fare comparison, external API access, webhook support and developer documentation. The current prototype uses illustrative route and fare estimates and does not claim live operator data.

**Future Scope:** Integrate official BMTC/BMRCL/GTFS feeds, real route geometry, live schedules, service alerts, accessibility data, persistent webhook subscriptions and user trip history.
