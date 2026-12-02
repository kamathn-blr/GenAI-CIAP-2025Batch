import type { PriceStatus } from "@/lib/types/product";

/**
 * Centralized price freshness thresholds (configurable via env or defaults).
 * - <= LIVE_FRESH_MS (5 min): Live price ("Fetched just now")
 * - <= RECENT_MS (60 min): Cached result ("Recently checked")
 * - > STALE_MS (24 hours): Stale
 */
export const FRESHNESS_CONFIG = {
  LIVE_FRESH_MS: Number(process.env.PRICE_LIVE_FRESH_MS || 5 * 60 * 1000),
  RECENT_MS: Number(process.env.PRICE_RECENT_MS || 60 * 60 * 1000),
  STALE_MS: Number(process.env.PRICE_STALE_MS || 24 * 60 * 60 * 1000),
} as const;

export function classifyPriceFreshness(params: {
  lastFetchedAt: string;
  isDemo: boolean;
  currentPrice: number | null;
  fromCache?: boolean;
}): {
  status: PriceStatus;
  label: string;
} {
  if (params.isDemo) {
    return { status: "demo", label: "Demo sample" };
  }
  if (params.currentPrice === null || params.currentPrice <= 0) {
    return { status: "unavailable", label: "Not currently available" };
  }

  const fetchedMs = new Date(params.lastFetchedAt).getTime();
  if (Number.isNaN(fetchedMs)) {
    return { status: "stale", label: "Stale (unknown timestamp)" };
  }

  const ageMs = Math.max(0, Date.now() - fetchedMs);

  if (params.fromCache) {
    if (ageMs > FRESHNESS_CONFIG.STALE_MS) {
      return { status: "stale", label: "Stale cached result" };
    }
    return { status: "cached", label: "Cached result" };
  }

  if (ageMs <= FRESHNESS_CONFIG.LIVE_FRESH_MS) {
    return { status: "verified_live", label: "Fetched just now" };
  }
  if (ageMs <= FRESHNESS_CONFIG.RECENT_MS) {
    return { status: "cached", label: "Recently checked" };
  }
  if (ageMs <= FRESHNESS_CONFIG.STALE_MS) {
    return { status: "cached", label: "Cached result" };
  }
  return { status: "stale", label: "Stale" };
}
