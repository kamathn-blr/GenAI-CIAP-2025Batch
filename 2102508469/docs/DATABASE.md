# PriceWise Database Architecture (Supabase PostgreSQL)

Migrations are located in `supabase/migrations/`:
- `0001_initial_schema.sql` — Tables, indexes, constraints, triggers, seed categories & providers
- `0002_rls_policies.sql` — Row Level Security policies, `is_admin()` helper, `handle_new_user()` trigger

## Tables Implemented

1. `profiles` — User profile, `role` (`'user' | 'admin'`), currency, email alert preference
2. `categories` — Product categories + JSONB spec templates
3. `products` — Canonical normalized product variants (`variant_signature`, `is_demo`, `last_synced_at`)
4. `product_identifiers` — Unique `(identifier_type, identifier_value)` for GTIN, EAN, UPC, MPN, ASIN, FSN, Google Product ID
5. `product_specifications` — JSONB specs, highlights, warranty
6. `retailers` — Indian marketplace retailers
7. `providers` — External API providers & rate limits
8. `product_offers` — Retailer offers per product (`shipping_cost` nullable, `estimated_total` nullable, `price_status`, `match_confidence`, `uncertain_match`)
9. `price_history` — Timestamped verified price snapshots & Keepa historical records (`source_type`, `is_demo`)
10. `wishlists` — User wishlist containers
11. `wishlist_items` — Saved items with price-at-save snapshot
12. `comparisons` — Saved user comparison sessions
13. `comparison_items` — Up to 4 positioned items per comparison
14. `price_alerts` — Target price alerts with active status, channel toggles, `last_checked_at`, `last_triggered_at`
15. `notifications` — In-app price-drop & system alerts
16. `recently_viewed` — Per-user viewed product history
17. `search_history` — Per-user search query history
18. `provider_sync_logs` — Sanitized external API telemetry (status, HTTP status, duration_ms, error_message)
19. `admin_settings` — Server-managed platform configuration
20. `assistant_conversations` & `assistant_messages` — Grounded AI buying assistant conversation persistence

## Row Level Security (RLS)

- Public catalog tables (`categories`, `products`, `product_identifiers`, `product_specifications`, `retailers`, `product_offers`, `price_history`) allow public `SELECT`; writes require `service_role` or `public.is_admin()`.
- Private user tables (`wishlists`, `wishlist_items`, `comparisons`, `comparison_items`, `price_alerts`, `notifications`, `recently_viewed`, `search_history`, `assistant_conversations`, `assistant_messages`) restrict all operations to `auth.uid() = user_id`.
- `profiles` prevents users from escalating their own `role` column via `WITH CHECK (role = current role)`.
- `provider_sync_logs`, `providers`, and `admin_settings` are strictly admin/service-role only.
