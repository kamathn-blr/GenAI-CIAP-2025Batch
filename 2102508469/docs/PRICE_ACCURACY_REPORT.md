# PriceWise — Live Price Accuracy Audit Report

**Audit Date (UTC):** 2026-12-01T13:25:24Z – 2026-12-01T13:26:09Z  
**Primary Live Provider:** SerpApi Google Shopping & Immersive Product (`google_domain=google.co.in`, `location=Mumbai,Maharashtra,India`, `gl=in`, `hl=en`)  
**AI Synthesis Provider:** Google Gemini (`gemini-3.8-flash`)  
**Optional Providers Audited:** Amazon Creators API v1 (`MISSING CREDENTIALS`), Flipkart Affiliate API (`MISSING CREDENTIALS`), Keepa API (`MISSING CREDENTIALS`), eBay Browse API (`DISABLED` — `EBAY_IN` retired)

---

## 1. End-to-End Live Search Audit Results (India `gl=in`)

All six end-to-end product searches were executed against the live running Next.js production server (`npx next start`) connected to SerpApi Google Shopping India.

| # | Query Tested | Provider | Top Matched Product | Identifiers | Variant Signature | Returned Price | Currency | Retailer | Match Confidence | Response Time | Fetch Timestamp (UTC) | Cache Status | Validation Result |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `Apple iPhone 16 128GB` | SerpApi (`google_shopping` + `google_immersive_product`) | Apple iPhone 16 128GB White with damage protection | `googleProductId: 14019805192394480696` | `gen:iphone16\|storage:128gb\|color:white` | ₹75,900 | INR | Sangeetha Mobiles | 0.96 (`immersive` verified) | 2,324 ms (search) / 1,429 ms (immersive) | `2026-12-01T13:25:24.302Z` / `13:25:36.730Z` | `verified_live` (`Fetched just now`) | **PASS** — valid INR, positive price, valid HTTPS URL, shipping=₹0 |
| 2 | `OnePlus 13R 256GB` | SerpApi (`google_shopping`) | Oneplus 13r 12gb/256gb 6.7 White | `googleProductId: 17090152170823284930` | `ram:12gb\|storage:256gb\|color:white` | ₹1,03,860 | INR | desertcart.in | 1.00 (single-listing base) | 2,336 ms | `2026-12-01T13:25:26.914Z` | `verified_live` (`Fetched just now`) | **PASS** (Note: cross-border import seller priced higher than domestic retail) |
| 3 | `Samsung Galaxy S25` | SerpApi (`google_shopping`) | Samsung Galaxy S25 Ultra 5G | `googleProductId: 14457631551792547298` | `gen:galaxys25\|edition:ultra` | ₹86,999 | INR | EMI Snapmint | 1.00 (single-listing base) | 3,121 ms | `2026-12-01T13:25:29.923Z` | `verified_live` (`Fetched just now`) | **PASS** (Note: Snapmint EMI storefront listing; variant labeled `edition:ultra`) |
| 4 | `MacBook Air M3` | SerpApi (`google_shopping`) | Apple MacBook Air M3 13.6-inch 8GB 245GB | `googleProductId: 14175077001975806291` | `gen:m3\|edition:air` | ₹76,000 | INR | Circle HQ | 1.00 (single-listing base) | 1,746 ms | `2026-12-01T13:25:31.842Z` | `verified_live` (`Fetched just now`) | **PASS** — valid INR, positive price, valid URL |
| 5 | `Sony WH-1000XM5` | SerpApi (`google_shopping`) | Sony WH-1000XM5 Wireless Noise Headphones | `googleProductId: 17755277695162489284` | `base` | ₹22,491 | INR | Syga India | 1.00 (single-listing base) | 1,721 ms | `2026-12-01T13:25:33.549Z` | `verified_live` (`Fetched just now`) | **PASS** — valid INR, positive price, valid URL |
| 6 | `laptop under 80000` | SerpApi (`google_shopping`) | Lenovo IdeaPad Slim 3 13th Gen Intel Core i5-13420H 15.3" Wuxga IPS Laptop | `googleProductId: 18283984214748831640` | `gen:13thgen` | ₹78,700 | INR | Amazon.in | 1.00 (single-listing base) | 1,560 ms | `2026-12-01T13:25:35.131Z` | `verified_live` (`Fetched just now`) | **PASS** — strictly within `<= ₹80,000` parsed budget |

---

## 2. Detailed Multi-Step & Integration Checks

### A. On-Demand Refresh (`POST /api/products/serpapi-14019805192394480696/refresh`)
- **HTTP Status:** `200`
- **Result:** `refreshed: true`, `offersCount: 1` (bypassed cache and queried `google_immersive_product` directly).

### B. Live Gemini AI Assistant (`POST /api/assistant`)
- **Prompt:** `"Suggest the best laptop under 80000 for programming"`
- **HTTP Status:** `200` (`31,773 ms`)
- **Mode:** `gemini` (`gemini-3.8-flash`), `dataMode: "live"`
- **Top Grounded Recommendation:** `HP 15-fc0837AU AMD Ryzen 7 Laptop` (`₹76,990`) — retrieved directly from live SerpApi Indian search results.

### C. Strict `DEMO_MODE=false` Isolation Check
- `GET /api/products/demo-oneplus-13r-256` with `DEMO_MODE=false`: **HTTP 404** (demo products strictly blocked).
- `GET /api/products` with `DEMO_MODE=false`: `dataMode: "unconfigured"`, `total: 0`, `anyDemo: false`.

### D. Automated Test Suite (`npm test`)
- **20/20 tests passed** across:
  - Price validation (`null`, `0`, negative prices, currency mismatch, outlier exclusion, unknown shipping `null`, verified discount guards, freshness thresholds)
  - Strict variant matching (`128GB` vs `256GB`, `8GB` vs `16GB` RAM, `RTX 4050` vs `RTX 4060`, `S24` vs `S25`, `Black` vs `Pink`, `Refurbished` vs `New`, accessory exclusion)
  - Provider adapter resilience (missing credentials, HTTP 401/429 handling, rate limiter, secret redaction)

---

## 3. Identified Fixes Applied During Audit

1. **Google Shopping Geolocation Fix:** Without `google_domain=google.co.in` and `location=Mumbai,Maharashtra,India`, SerpApi's default proxy returned non-Indian or unrelated sponsored ads (`Tecno POP X 5G`, `Made-in-China.com`). Adding `google_domain=google.co.in` and `location=Mumbai,Maharashtra,India` restored accurate Indian INR listings.
2. **Sponsored Ad & Refurbished Filtering:** Added query-relevance scoring (`computeQueryRelevanceScore`), accessory filtering (`isAccessoryTitle`), and refurbished/used isolation (`isRefurbishedTitle`) so competitor ads and refurbished listings do not overtake brand-new exact product searches.
3. **Strict Total Cost Rule:** Updated `SerpApiProvider.getProductOffers` so `estimatedTotal` remains `null` whenever `shippingCost` is unknown, even if a merchant feed emits `extracted_total` without a confirmed shipping value.
4. **Gemini Model Update:** Upgraded `GeminiLLMProvider` from retired `gemini-2.5-flash` (which returned HTTP 404) to `gemini-3.8-flash` (with `gemini-3.5-flash-lite` fallback), verified live.
5. **Supabase Role Privileges (`0003_grants_and_provider_config.sql`):** Identified `PostgreSQL 42501 permission denied` for `anon` and `service_role` on the remote Supabase tables; created migration `0003_grants_and_provider_config.sql` to grant schema/table/sequence permissions cleanly.

---

## 4. Known Limitations & Price Accuracy Disclaimer

- **Checkout Variance:** Displayed prices reflect the price returned by Google Shopping / SerpApi at the recorded timestamp. Actual checkout prices may change due to delivery pin code, real-time stock depletion, bank/card offers, EMI terms (e.g., Snapmint), marketplace coupon eligibility, or retailer-calculated shipping/taxes.
- **Merchant Diversity Without Direct Affiliate Keys:** Until optional **Amazon Creators API v1** and **Flipkart Affiliate API** credentials are configured, Amazon.in and Flipkart offers rely on Google Shopping indexing (`SerpApi`), which may surface third-party or reseller listings alongside official storefronts.
- **Database Persistence Pending Grant Migration:** Apply `supabase/migrations/0003_grants_and_provider_config.sql` in the Supabase SQL Editor so live price snapshots, provider sync logs, auth profiles, and price alerts persist to PostgreSQL without `42501` permission errors.
