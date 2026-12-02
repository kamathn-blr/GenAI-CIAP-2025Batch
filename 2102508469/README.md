# PriceWise — Online Product Comparison & AI Buying Assistant

PriceWise is a full-stack Indian e-commerce price comparison, technical specification analysis, price history tracking, and AI-assisted purchasing platform built with Next.js App Router, TypeScript, Tailwind CSS, Supabase (PostgreSQL + Auth + SSR + RLS), Recharts, Resend, and the Google Gemini API (`@google/genai`).

---

## Key Features

- **Unified Live Marketplace Providers**:
  - **SerpApi (`google_shopping` + `google_immersive_product` + `google_product`)** configured for India (`gl=in`, INR).
  - **Amazon Creators API v1** (OAuth 2.0 `creatorsapi.amazon`, `www.amazon.in`, EU/IN token endpoint — replaces deprecated PA-API 5.0).
  - **Flipkart Affiliate API** (`affiliate-api.flipkart.net`, keyword search & FSN lookup).
  - **Keepa API** (`domain=10` for `amazon.in`, packed CSV time-series price history & deals).
  - **eBay Browse API** (OAuth 2.0 international fallback; `EBAY_IN` is retired).
- **Strict Variant-Aware Product Matching**: Matches by GTIN/EAN/UPC/ASIN/FSN/MPN and normalized model/variant signatures, explicitly blocking merging of distinct storage/RAM/tier variants (e.g., `128 GB` vs `256 GB`).
- **Transparent Price Provenance**: Clearly distinguishes `Verified Live`, `Cached`, `Stale`, `Unavailable`, and `Demo Sample` prices. Unknown shipping is never treated as ₹0.
- **Category-Aware Side-by-Side Comparison**: Compare up to 4 products across tailored templates (Smartphones, Laptops, Headphones, Monitors, Tablets, Smartwatches, Cameras, Appliances) with automatic winner detection, difference highlighting, and value scoring.
- **Price History & Alerts**: Interactive Recharts price charts, lowest/highest/average stats, target-price alerts, in-app notifications, Resend emails, and Vercel Cron scheduled refreshes.
- **Grounded AI Buying Assistant**: Uses `@google/genai` (`gemini-2.5-flash`) strictly grounded in retrieved catalog offers, with a deterministic recommendation fallback when `GEMINI_API_KEY` is not configured.
- **Supabase Auth + Row Level Security**: Email/password, Google OAuth, password reset, user dashboard, wishlist, saved comparisons, and server-verified Admin Console.

---

## Folder Structure

```text
├── app/
│   ├── api/                 # Route handlers (products, search, compare, wishlist, alerts, notifications, assistant, cron, admin)
│   ├── auth/callback/       # Supabase Auth PKCE callback
│   ├── admin/               # Server-authorized Admin Dashboard
│   ├── alerts/              # Price alerts & notifications UI
│   ├── assistant/           # AI Buying Assistant UI
│   ├── compare/             # Side-by-side comparison UI
│   ├── dashboard/           # User dashboard
│   ├── deals/               # Verified deals page
│   ├── products/[id]/       # Product details, retailer comparison table, Recharts price history
│   ├── search/              # Comprehensive search with filters & sorting
│   ├── wishlist/            # Saved wishlist page
│   └── login|signup|forgot-password|reset-password/
├── components/              # UI primitives, layout chrome, product cards, charts, assistant chat
├── lib/
│   ├── config/env.ts        # Environment & provider status checks
│   ├── demo/catalog.ts      # Isolated DEMO_MODE sample catalog
│   ├── providers/           # SerpApi, Amazon Creators, Flipkart, Keepa, eBay, Matcher, Rate Limiter, Registry
│   ├── services/            # Product, Comparison, Assistant, Alert, Email, Admin services
│   └── supabase/            # SSR, Browser, Service Role Admin, and Proxy clients
├── supabase/migrations/     # 0001_initial_schema.sql & 0002_rls_policies.sql
├── docs/                    # Architecture, API integrations, Database, Implementation status
├── tests/                   # Unit & integration tests
├── proxy.ts                 # Next.js 16 Proxy for Supabase SSR session refresh
└── vercel.json              # Vercel Cron schedule (/api/cron/refresh-prices)
```

---

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env.local
```

Populate `.env.local`:

- **Supabase**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Live Product Providers** (configure at least `SERPAPI_API_KEY` for immediate Indian multi-retailer results):
  - `SERPAPI_API_KEY`
  - `AMAZON_CREATORS_CREDENTIAL_ID`, `AMAZON_CREATORS_CREDENTIAL_SECRET`, `AMAZON_ASSOCIATES_PARTNER_TAG`
  - `FLIPKART_AFFILIATE_ID`, `FLIPKART_AFFILIATE_TOKEN`
  - `KEEPA_API_KEY`
- **AI Assistant**: `GEMINI_API_KEY`
- **Email Alerts**: `RESEND_API_KEY`, `EMAIL_FROM`
- **Cron Security**: `CRON_SECRET`
- **Demo Mode**: `DEMO_MODE=true` / `NEXT_PUBLIC_DEMO_MODE=true` (keep `false` in strict live-only production)

### 3. Supabase Database & Auth Setup

1. Create a project at [supabase.com](https://supabase.com).
2. Run `supabase/migrations/0001_initial_schema.sql` and `supabase/migrations/0002_rls_policies.sql` in the **Supabase SQL Editor** (or via `supabase db push`).
3. In **Authentication -> URL Configuration**, add:
   - Site URL: `http://localhost:3000` (and your production Vercel URL)
   - Redirect URL: `http://localhost:3000/auth/callback`
4. (Optional) Enable **Google OAuth** under **Authentication -> Providers -> Google**.
5. Promote an admin user via SQL:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
   ```

### 4. Run Development Server

```bash
npm run dev
```

### 5. Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

---

## Deployment (Vercel)

1. Push repository to GitHub/GitLab and import into Vercel.
2. Add all environment variables from `.env.example` in Vercel Project Settings.
3. `vercel.json` automatically configures Vercel Cron to trigger `/api/cron/refresh-prices` every 6 hours using `CRON_SECRET`.
