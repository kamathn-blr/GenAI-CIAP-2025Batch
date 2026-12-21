-- =============================================================================
-- PriceWise Grants & Provider Integration Telemetry - Migration 0003
-- Fixes PostgREST 42501 table privileges and adds provider quota/telemetry fields
-- =============================================================================

-- 1. Ensure schema usage and role privileges for Supabase API roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

-- Public catalog read privileges
GRANT SELECT ON
  public.categories,
  public.products,
  public.product_identifiers,
  public.product_specifications,
  public.retailers,
  public.product_offers,
  public.price_history
TO anon, authenticated;

-- Authenticated user private table privileges (enforced by RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.wishlists,
  public.wishlist_items,
  public.comparisons,
  public.comparison_items,
  public.price_alerts,
  public.notifications,
  public.recently_viewed,
  public.search_history,
  public.assistant_conversations,
  public.assistant_messages
TO authenticated;

-- Admin-managed tables (enforced by is_admin() RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.providers,
  public.provider_sync_logs,
  public.admin_settings,
  public.categories,
  public.products,
  public.product_identifiers,
  public.product_specifications,
  public.retailers,
  public.product_offers,
  public.price_history
TO authenticated;

-- 2. Extend public.providers with pricing tier, priority, quota & telemetry fields
ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS pricing_tier TEXT NOT NULL DEFAULT 'free' CHECK (pricing_tier IN ('free', 'freemium', 'paid')),
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS monthly_quota INTEGER,
  ADD COLUMN IF NOT EXISTS last_success_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS last_error_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS total_requests INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS successful_requests INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS failed_requests INTEGER NOT NULL DEFAULT 0;

UPDATE public.providers
SET pricing_tier = 'freemium', priority = 1, monthly_quota = 250, is_enabled = TRUE
WHERE id = 'serpapi';

UPDATE public.providers
SET pricing_tier = 'free', priority = 10
WHERE id IN ('amazon_creators', 'flipkart_affiliate', 'ebay_browse');

UPDATE public.providers
SET pricing_tier = 'paid', priority = 20
WHERE id = 'keepa';
