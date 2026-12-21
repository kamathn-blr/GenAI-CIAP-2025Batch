# External Product Data & Service API Evaluation

## Provider Evaluation Matrix (India Market Focus)

| Provider | Indian Marketplace Support | Data Available | Authentication | Cost / Access |
|---|---|---|---|---|
| **SerpApi Google Shopping & Product** | **Yes** (`gl=in`, `hl=en`, INR) across Amazon.in, Flipkart, Croma, Reliance Digital, Vijay Sales, Tata CLiQ | Search listings, prices, original prices, retailer links, ratings, reviews, delivery info, multi-store offers & specs via `google_immersive_product` | `SERPAPI_API_KEY` query parameter | Free trial: 250 searches/mo; Paid plans from $25/mo |
| **Amazon Creators API v1** | **Yes** (`www.amazon.in`, `en_IN`, INR) | `searchItems`, `getItems`, ASIN/EAN/UPC, images, `offersV2.listings.price`, affiliate links | OAuth 2.0 Client Credentials (`api.amazon.co.uk/auth/o2/token`) + `partnerTag` | Free for approved Amazon Associates India accounts meeting qualifying sales threshold (10 sales / 30 days) |
| **Flipkart Affiliate API** | **Yes** (`flipkart.com`, INR) | Keyword search (`/affiliate/search/json`), FSN product lookup, DOTD offers, affiliate URLs | `Fk-Affiliate-Id` & `Fk-Affiliate-Token` headers | Free for legacy/approved affiliates; new direct public sign-ups are currently restricted |
| **Keepa API** | **Yes** (`domain=10` for `amazon.in`, INR) | Historical price CSV time-series (Amazon, Marketplace New, Buy Box), lowest/avg prices, `/deal` | `KEEPA_API_KEY` query parameter | Paid prepaid plans starting ~€49/mo (no free API tier) |
| **eBay Browse API** | **No** (`EBAY_IN` is retired in Buy/Browse REST APIs) | International listings (`EBAY_US` / `EBAY_GB`) | OAuth 2.0 Client Credentials | Free developer tier (requires app approval); disabled by default for India |
| **Croma / Reliance Digital / Vijay Sales / Tata CLiQ** | **Yes** (Indian retailers) | Covered via **SerpApi Google Shopping (`gl=in`)** or third-party affiliate networks (Cuelinks / Admitad) | No standalone public direct developer APIs | Do not scrape due to anti-bot & ToS restrictions |

## Implemented Adapter Status

All five adapters are implemented in `lib/providers/`:
- `serpapi-provider.ts`
- `amazon-provider.ts`
- `flipkart-provider.ts`
- `keepa-provider.ts`
- `ebay-provider.ts`

Live execution requires configuring the corresponding credentials in `.env.local`.
