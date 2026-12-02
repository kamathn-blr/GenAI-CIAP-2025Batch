# PriceWise System Architecture

## 1. High-Level Overview

PriceWise follows a modular layered architecture inside Next.js App Router:

```text
[Next.js App Router UI & RSC]
        │
        ▼
[Next.js API Route Handlers (Zod Validation + Rate Limiting)]
        │
        ├──► [Service Layer] (lib/services/*)
        │       ├── product-service.ts      (Search, Caching, Persistence, History)
        │       ├── comparison-service.ts   (Category-aware matrix, value scoring)
        │       ├── assistant-service.ts    (Grounded Gemini + deterministic fallback)
        │       ├── alert-service.ts        (Threshold checks + notifications)
        │       ├── email-service.ts        (Resend transactional email)
        │       └── admin-service.ts        (Server-verified admin telemetry)
        │
        ├──► [Provider Orchestration] (lib/providers/*)
        │       ├── provider-registry.ts    (Parallel calls, TTL cache, sync logs)
        │       ├── product-matcher.ts      (GTIN/EAN + variant isolation guard)
        │       ├── rate-limiter.ts         (Sliding-window limits, timeouts, retries)
        │       └── Adapters: SerpApi, Amazon Creators, Flipkart, Keepa, eBay
        │
        └──► [Supabase PostgreSQL + Auth + RLS]
```

## 2. Core Design Guarantees

1. **Strict Demo vs Live Isolation**:
   - `DEMO_MODE` records carry `isDemo: true`, `priceStatus: "demo"`, and `sourceProvider: "demo"`.
   - `evaluateProductMatch` explicitly rejects merging demo and live records.
   - `price_history` rows in Supabase are filtered by `is_demo = false` for live products.
2. **Variant Isolation**:
   - `extractVariantAttributes` parses RAM, storage, screen size, and model tier (`Pro`, `Max`, `Ultra`, `Air`, etc.).
   - Conflicting storage (e.g., `128gb` vs `256gb`) or RAM (`8gb` vs `16gb`) hard-fails matching with confidence `0.1`, preventing variant cross-contamination.
3. **Shipping & Total Cost Honesty**:
   - When a provider does not explicitly supply shipping cost or `"Free Delivery"`, `shippingCost` and `estimatedTotal` remain `null` and UI renders `"Unknown (verify at checkout)"`.
4. **Server-Side Security**:
   - `SUPABASE_SERVICE_ROLE_KEY`, provider keys, `GEMINI_API_KEY`, `RESEND_API_KEY`, and `CRON_SECRET` are strictly server-only (`import "server-only"` on admin/email/alert/assistant modules).
   - `proxy.ts` refreshes Supabase SSR cookies and protects `/dashboard`, `/wishlist`, `/alerts`, and `/admin` in production.
   - `/admin` and `/api/admin/overview` enforce `profiles.role = 'admin'` on the server.
