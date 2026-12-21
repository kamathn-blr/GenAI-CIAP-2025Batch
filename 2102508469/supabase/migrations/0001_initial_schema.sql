-- =============================================================================
-- PriceWise Database Schema - Migration 0001
-- PostgreSQL / Supabase
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  preferred_currency TEXT NOT NULL DEFAULT 'INR',
  email_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  spec_template JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  brand TEXT,
  model TEXT,
  variant_signature TEXT, -- e.g., "ram:8gb|storage:128gb|color:black" to prevent merging distinct variants
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  category_slug TEXT,
  description TEXT,
  primary_image_url TEXT,
  gallery_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  rating NUMERIC(3,2),
  review_count INTEGER NOT NULL DEFAULT 0,
  best_price NUMERIC(12,2),
  best_original_price NUMERIC(12,2),
  currency TEXT NOT NULL DEFAULT 'INR',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  data_source TEXT NOT NULL DEFAULT 'live',
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON public.products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products (brand);
CREATE INDEX IF NOT EXISTS idx_products_category_slug ON public.products (category_slug);
CREATE INDEX IF NOT EXISTS idx_products_variant ON public.products (brand, model, variant_signature);
CREATE INDEX IF NOT EXISTS idx_products_is_demo ON public.products (is_demo);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Product Identifiers
CREATE TABLE IF NOT EXISTS public.product_identifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  identifier_type TEXT NOT NULL CHECK (identifier_type IN ('gtin', 'ean', 'upc', 'mpn', 'asin', 'fsn', 'google_product_id', 'ebay_item_id')),
  identifier_value TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (identifier_type, identifier_value)
);

CREATE INDEX IF NOT EXISTS idx_product_identifiers_product_id ON public.product_identifiers (product_id);

CREATE TRIGGER trg_product_identifiers_updated_at
  BEFORE UPDATE ON public.product_identifiers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Product Specifications
CREATE TABLE IF NOT EXISTS public.product_specifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  warranty TEXT,
  source_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_specs_gin ON public.product_specifications USING gin (specs);

CREATE TRIGGER trg_product_specifications_updated_at
  BEFORE UPDATE ON public.product_specifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Retailers
CREATE TABLE IF NOT EXISTS public.retailers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  domain TEXT,
  logo_url TEXT,
  country TEXT NOT NULL DEFAULT 'IN',
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_retailers_updated_at
  BEFORE UPDATE ON public.retailers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Providers
CREATE TABLE IF NOT EXISTS public.providers (
  id TEXT PRIMARY KEY, -- serpapi, amazon_creators, flipkart_affiliate, keepa, ebay_browse
  name TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_configured BOOLEAN NOT NULL DEFAULT FALSE,
  supports_search BOOLEAN NOT NULL DEFAULT TRUE,
  supports_offers BOOLEAN NOT NULL DEFAULT TRUE,
  supports_history BOOLEAN NOT NULL DEFAULT FALSE,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
  last_health_check_at TIMESTAMPTZ,
  last_health_status TEXT DEFAULT 'unknown',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_providers_updated_at
  BEFORE UPDATE ON public.providers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Product Offers
CREATE TABLE IF NOT EXISTS public.product_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  retailer_id UUID REFERENCES public.retailers(id) ON DELETE SET NULL,
  retailer_name TEXT NOT NULL,
  retailer_slug TEXT NOT NULL,
  provider_id TEXT NOT NULL REFERENCES public.providers(id) ON DELETE RESTRICT,
  listing_identifier TEXT NOT NULL,
  product_title TEXT NOT NULL,
  product_url TEXT NOT NULL,
  affiliate_url TEXT,
  current_price NUMERIC(12,2),
  original_price NUMERIC(12,2),
  currency TEXT NOT NULL DEFAULT 'INR',
  shipping_cost NUMERIC(12,2), -- NULL means unknown, NEVER coerce unknown to 0
  estimated_total NUMERIC(12,2), -- NULL if shipping is unknown or price unavailable
  discount_percent NUMERIC(5,2),
  rating NUMERIC(3,2),
  review_count INTEGER,
  availability TEXT NOT NULL DEFAULT 'unknown' CHECK (availability IN ('in_stock', 'limited', 'out_of_stock', 'preorder', 'unknown')),
  delivery_estimate TEXT,
  price_status TEXT NOT NULL DEFAULT 'verified_live' CHECK (price_status IN ('verified_live', 'cached', 'stale', 'unavailable', 'demo')),
  match_confidence NUMERIC(4,3) NOT NULL DEFAULT 1.000,
  uncertain_match BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  last_fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, provider_id, listing_identifier)
);

CREATE INDEX IF NOT EXISTS idx_product_offers_product_id ON public.product_offers (product_id);
CREATE INDEX IF NOT EXISTS idx_product_offers_price ON public.product_offers (current_price);
CREATE INDEX IF NOT EXISTS idx_product_offers_is_demo ON public.product_offers (is_demo);

CREATE TRIGGER trg_product_offers_updated_at
  BEFORE UPDATE ON public.product_offers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Price History
CREATE TABLE IF NOT EXISTS public.price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  offer_id UUID REFERENCES public.product_offers(id) ON DELETE SET NULL,
  retailer_name TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL,
  original_price NUMERIC(12,2),
  currency TEXT NOT NULL DEFAULT 'INR',
  source_type TEXT NOT NULL DEFAULT 'snapshot' CHECK (source_type IN ('keepa_historical', 'verified_snapshot', 'demo_sample')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_history_product_time ON public.price_history (product_id, recorded_at DESC);

-- 10. Wishlists
CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Saved Products',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE TRIGGER trg_wishlists_updated_at
  BEFORE UPDATE ON public.wishlists
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Wishlist Items
CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wishlist_id UUID NOT NULL REFERENCES public.wishlists(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  external_product_key TEXT NOT NULL,
  product_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  saved_price NUMERIC(12,2),
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, external_product_key)
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_user_id ON public.wishlist_items (user_id);

CREATE TRIGGER trg_wishlist_items_updated_at
  BEFORE UPDATE ON public.wishlist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Comparisons
CREATE TABLE IF NOT EXISTS public.comparisons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comparisons_user_id ON public.comparisons (user_id);

CREATE TRIGGER trg_comparisons_updated_at
  BEFORE UPDATE ON public.comparisons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 13. Comparison Items
CREATE TABLE IF NOT EXISTS public.comparison_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comparison_id UUID NOT NULL REFERENCES public.comparisons(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  external_product_key TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0 AND position < 4),
  product_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (comparison_id, external_product_key)
);

-- 14. Price Alerts
CREATE TABLE IF NOT EXISTS public.price_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  external_product_key TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_image_url TEXT,
  retailer_filter TEXT, -- NULL or 'any' means any verified retailer
  target_price NUMERIC(12,2) NOT NULL CHECK (target_price > 0),
  current_price NUMERIC(12,2),
  currency TEXT NOT NULL DEFAULT 'INR',
  notify_in_app BOOLEAN NOT NULL DEFAULT TRUE,
  notify_email BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ,
  last_triggered_at TIMESTAMPTZ,
  triggered_price NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_alerts_user_id ON public.price_alerts (user_id);
CREATE INDEX IF NOT EXISTS idx_price_alerts_active ON public.price_alerts (is_active) WHERE is_active = TRUE;

CREATE TRIGGER trg_price_alerts_updated_at
  BEFORE UPDATE ON public.price_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 15. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_id UUID REFERENCES public.price_alerts(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'price_drop' CHECK (type IN ('price_drop', 'system', 'alert_created')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, is_read, created_at DESC);

-- 16. Recently Viewed
CREATE TABLE IF NOT EXISTS public.recently_viewed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  external_product_key TEXT NOT NULL,
  product_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, external_product_key)
);

CREATE INDEX IF NOT EXISTS idx_recently_viewed_user_time ON public.recently_viewed (user_id, viewed_at DESC);

-- 17. Search History
CREATE TABLE IF NOT EXISTS public.search_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  category_slug TEXT,
  result_count INTEGER NOT NULL DEFAULT 0,
  searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_history_user_time ON public.search_history (user_id, searched_at DESC);

-- 18. Provider Sync Logs
CREATE TABLE IF NOT EXISTS public.provider_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  operation TEXT NOT NULL,
  query_or_target TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'error', 'rate_limited', 'timeout', 'unconfigured')),
  http_status INTEGER,
  duration_ms INTEGER,
  items_returned INTEGER DEFAULT 0,
  error_message TEXT, -- sanitized, never contains secrets
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_provider_sync_logs_provider_time ON public.provider_sync_logs (provider_id, created_at DESC);

-- 19. Admin Settings
CREATE TABLE IF NOT EXISTS public.admin_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_admin_settings_updated_at
  BEFORE UPDATE ON public.admin_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 20. AI Assistant Chat History (authenticated users)
CREATE TABLE IF NOT EXISTS public.assistant_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Shopping Consultation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assistant_conversations_user ON public.assistant_conversations (user_id, updated_at DESC);

CREATE TRIGGER trg_assistant_conversations_updated_at
  BEFORE UPDATE ON public.assistant_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.assistant_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.assistant_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  recommended_products JSONB NOT NULL DEFAULT '[]'::jsonb,
  mode TEXT NOT NULL DEFAULT 'gemini' CHECK (mode IN ('gemini', 'deterministic_fallback')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assistant_messages_conv ON public.assistant_messages (conversation_id, created_at ASC);

-- Seed default providers metadata
INSERT INTO public.providers (id, name, marketplace, is_enabled, is_configured, supports_search, supports_offers, supports_history, rate_limit_per_min)
VALUES
  ('serpapi', 'SerpApi Google Shopping & Product', 'India (gl=in)', TRUE, FALSE, TRUE, TRUE, FALSE, 30),
  ('amazon_creators', 'Amazon Creators API v1', 'amazon.in', TRUE, FALSE, TRUE, TRUE, FALSE, 60),
  ('flipkart_affiliate', 'Flipkart Affiliate API', 'flipkart.com', TRUE, FALSE, TRUE, TRUE, FALSE, 30),
  ('keepa', 'Keepa API', 'amazon.in (domain=10)', TRUE, FALSE, FALSE, TRUE, TRUE, 20),
  ('ebay_browse', 'eBay Browse API', 'International (EBAY_US/GB)', FALSE, FALSE, TRUE, TRUE, FALSE, 60)
ON CONFLICT (id) DO NOTHING;

-- Seed core Indian e-commerce categories
INSERT INTO public.categories (slug, name, description, icon)
VALUES
  ('smartphones', 'Smartphones', '5G smartphones, flagships, and budget phones', 'Smartphone'),
  ('laptops', 'Laptops', 'Ultrabooks, gaming, programming & ML workstations', 'Laptop'),
  ('headphones', 'Headphones & Audio', 'ANC wireless headphones, TWS earbuds, studio gear', 'Headphones'),
  ('tablets', 'Tablets', 'iPads, Android tablets, e-readers', 'Tablet'),
  ('smartwatches', 'Smartwatches', 'Fitness wearables & smartwatches', 'Watch'),
  ('monitors', 'Monitors & Displays', '4K, gaming, ultrawide & creator monitors', 'Monitor'),
  ('cameras', 'Cameras', 'Mirrorless, DSLR, action cameras', 'Camera'),
  ('appliances', 'Home Appliances', 'TVs, air purifiers, espresso & kitchen tech', 'Tv')
ON CONFLICT (slug) DO NOTHING;
