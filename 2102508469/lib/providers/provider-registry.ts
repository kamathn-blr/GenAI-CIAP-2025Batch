import { getProviderConfigStatuses } from "@/lib/config/env";
import { classifyPriceFreshness } from "@/lib/config/freshness";
import { AmazonCreatorsProvider } from "@/lib/providers/amazon-provider";
import { EbayBrowseProvider } from "@/lib/providers/ebay-provider";
import { FlipkartAffiliateProvider } from "@/lib/providers/flipkart-provider";
import { KeepaProvider } from "@/lib/providers/keepa-provider";
import { mergeNormalizedProducts } from "@/lib/providers/product-matcher";
import {
  isProviderEnabled,
  recordProviderOutcome,
} from "@/lib/providers/provider-config-store";
import type {
  ProductProvider,
  ProviderCallResult,
  ProviderSearchOptions,
} from "@/lib/providers/provider-interface";
import { SerpApiProvider } from "@/lib/providers/serpapi-provider";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  NormalizedProduct,
  PriceHistoryPoint,
  ProductIdentifiers,
  ProviderId,
  RetailerOffer,
} from "@/lib/types/product";
import { sanitizeError } from "@/lib/utils";

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

const searchCache = new Map<string, CacheEntry<NormalizedProduct[]>>();
const offersCache = new Map<
  string,
  CacheEntry<{
    offers: RetailerOffer[];
    specifications: Record<string, string>;
    description?: string;
    galleryUrls: string[];
  }>
>();

// Intelligent cache TTLs to minimize API costs on SerpApi's 250/month free plan
const SEARCH_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const OFFERS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const inFlightSearches = new Map<string, Promise<NormalizedProduct[]>>();
const inFlightOffers = new Map<
  string,
  Promise<{
    offers: RetailerOffer[];
    specifications: Record<string, string>;
    description?: string;
    galleryUrls: string[];
    warnings: string[];
  }>
>();

export function getAllProviders(): ProductProvider[] {
  return [
    new SerpApiProvider(),
    new AmazonCreatorsProvider(),
    new FlipkartAffiliateProvider(),
    new KeepaProvider(),
    new EbayBrowseProvider(),
  ];
}

export function getIndianMarketProviders(): ProductProvider[] {
  return getAllProviders().filter((p) => p.id !== "ebay_browse");
}

export function getActiveIndianProviders(): ProductProvider[] {
  return getIndianMarketProviders().filter(
    (p) =>
      p.isConfigured() &&
      p.id !== "demo" &&
      isProviderEnabled(p.id)
  );
}

export async function logProviderCall(
  providerId: ProviderId,
  operation: string,
  queryOrTarget: string,
  result: Pick<
    ProviderCallResult<unknown>,
    "ok" | "status" | "httpStatus" | "durationMs" | "error"
  >,
  itemsReturned: number
) {
  if (providerId === "demo") return;
  await recordProviderOutcome(providerId, {
    ok: result.ok,
    status: result.status,
    httpStatus: result.httpStatus,
    durationMs: result.durationMs,
    error: result.error,
  });

  try {
    const admin = createAdminClient();
    if (!admin) return;
    await admin.from("provider_sync_logs").insert({
      provider_id: providerId,
      operation,
      query_or_target: queryOrTarget.slice(0, 180),
      status: result.status,
      http_status: result.httpStatus ?? null,
      duration_ms: result.durationMs,
      items_returned: itemsReturned,
      error_message: result.error ? sanitizeError(result.error) : null,
    });
  } catch {
    // Non-blocking audit logging
  }
}

export async function searchLiveProviders(
  query: string,
  options: ProviderSearchOptions & { forceRefresh?: boolean } = {}
): Promise<{
  products: NormalizedProduct[];
  activeProviders: ProviderId[];
  unconfiguredProviders: { id: ProviderId; name: string; reason: string }[];
  warnings: string[];
  fromCache: boolean;
}> {
  const cacheKey = JSON.stringify({
    query: query.trim().toLowerCase(),
    category: options.category,
    minPrice: options.minPrice,
    maxPrice: options.maxPrice,
  });

  const configured = getActiveIndianProviders();
  const statuses = getProviderConfigStatuses();
  const unconfiguredProviders = statuses
    .filter((s) => !s.configured)
    .map((s) => ({
      id: s.id,
      name: s.name,
      reason: `Missing ${s.missingEnvVars.join(", ")}`,
    }));

  if (!options.forceRefresh) {
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAtMs) {
      return {
        products: cached.value.map((p) => {
          const fresh = classifyPriceFreshness({
            lastFetchedAt: p.lastUpdatedAt,
            isDemo: false,
            currentPrice: p.bestPrice,
            fromCache: true,
          });
          return {
            ...p,
            priceStatus: fresh.status,
            offers: p.offers.map((o) => {
              const oFresh = classifyPriceFreshness({
                lastFetchedAt: o.lastFetchedAt,
                isDemo: false,
                currentPrice: o.currentPrice,
                fromCache: true,
              });
              return {
                ...o,
                priceStatus: oFresh.status,
                freshnessLabel: oFresh.label,
              };
            }),
          };
        }),
        activeProviders: configured.map((p) => p.id),
        unconfiguredProviders,
        warnings: [],
        fromCache: true,
      };
    }
  }

  if (configured.length === 0) {
    return {
      products: [],
      activeProviders: [],
      unconfiguredProviders,
      warnings: [
        "No active live product-data provider is enabled/configured. Enable SerpApi (SERPAPI_API_KEY) in Admin or .env.local.",
      ],
      fromCache: false,
    };
  }

  // Deduplicate concurrent identical search requests
  const existingInFlight = inFlightSearches.get(cacheKey);
  if (existingInFlight && !options.forceRefresh) {
    const deduped = await existingInFlight;
    return {
      products: deduped,
      activeProviders: configured.map((p) => p.id),
      unconfiguredProviders,
      warnings: [],
      fromCache: true,
    };
  }

  const warnings: string[] = [];
  const searchPromise = (async () => {
    const results = await Promise.all(
      configured.map(async (provider) => {
        const res = await provider.searchProducts(query, options);
        await logProviderCall(
          provider.id,
          "searchProducts",
          query,
          res,
          res.data.length
        );
        return res;
      })
    );

    const rawProducts: NormalizedProduct[] = [];
    for (const res of results) {
      if (res.ok) {
        rawProducts.push(...res.data);
      } else if (res.error) {
        warnings.push(`${res.providerId}: ${res.error}`);
      }
    }

    const merged = mergeNormalizedProducts(rawProducts);
    if (merged.length > 0) {
      searchCache.set(cacheKey, {
        value: merged,
        expiresAtMs: Date.now() + SEARCH_CACHE_TTL_MS,
      });
    }
    return merged;
  })();

  inFlightSearches.set(cacheKey, searchPromise);
  try {
    const merged = await searchPromise;
    return {
      products: merged,
      activeProviders: configured.map((p) => p.id),
      unconfiguredProviders,
      warnings,
      fromCache: false,
    };
  } finally {
    inFlightSearches.delete(cacheKey);
  }
}

export async function fetchLiveProductOffers(
  identifiers: ProductIdentifiers,
  options?: { forceRefresh?: boolean }
): Promise<{
  offers: RetailerOffer[];
  specifications: Record<string, string>;
  description?: string;
  galleryUrls: string[];
  warnings: string[];
  fromCache?: boolean;
}> {
  const cacheKey = JSON.stringify(identifiers);
  if (!options?.forceRefresh) {
    const cached = offersCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAtMs) {
      return {
        ...cached.value,
        offers: cached.value.offers.map((o) => ({
          ...o,
          priceStatus: "cached",
        })),
        warnings: [],
        fromCache: true,
      };
    }
  }

  const providers = getActiveIndianProviders();
  if (providers.length === 0) {
    return {
      offers: [],
      specifications: {},
      galleryUrls: [],
      warnings: ["No active live providers configured."],
    };
  }

  const existingInFlight = inFlightOffers.get(cacheKey);
  if (existingInFlight && !options?.forceRefresh) {
    return await existingInFlight;
  }

  const offerPromise = (async () => {
    const results = await Promise.all(
      providers.map(async (provider) => {
        const res = await provider.getProductOffers(identifiers);
        await logProviderCall(
          provider.id,
          "getProductOffers",
          cacheKey,
          res,
          res.data.offers.length
        );
        return res;
      })
    );

    const offers: RetailerOffer[] = [];
    const specifications: Record<string, string> = {};
    const galleryUrls: string[] = [];
    let description: string | undefined;
    const warnings: string[] = [];

    for (const res of results) {
      if (res.ok) {
        offers.push(...res.data.offers);
        if (res.data.specifications) {
          Object.assign(specifications, res.data.specifications);
        }
        if (res.data.galleryUrls) {
          galleryUrls.push(...res.data.galleryUrls);
        }
        if (
          res.data.description &&
          (!description || res.data.description.length > description.length)
        ) {
          description = res.data.description;
        }
      } else if (res.error && !res.error.includes("Missing")) {
        warnings.push(`${res.providerId}: ${res.error}`);
      }
    }

    const dedupedGallery = Array.from(new Set(galleryUrls));
    if (offers.length > 0) {
      offersCache.set(cacheKey, {
        value: {
          offers,
          specifications,
          description,
          galleryUrls: dedupedGallery,
        },
        expiresAtMs: Date.now() + OFFERS_CACHE_TTL_MS,
      });
    }

    return {
      offers,
      specifications,
      description,
      galleryUrls: dedupedGallery,
      warnings,
    };
  })();

  inFlightOffers.set(cacheKey, offerPromise);
  try {
    return await offerPromise;
  } finally {
    inFlightOffers.delete(cacheKey);
  }
}

export async function fetchLivePriceHistory(
  identifiers: ProductIdentifiers
): Promise<{ points: PriceHistoryPoint[]; warnings: string[] }> {
  const keepa = new KeepaProvider();
  if (!keepa.isConfigured() || !isProviderEnabled("keepa")) {
    return {
      points: [],
      warnings: [],
    };
  }

  const res = await keepa.getPriceHistory(identifiers);
  await logProviderCall(
    "keepa",
    "getPriceHistory",
    JSON.stringify(identifiers),
    res,
    res.data.length
  );

  return {
    points: res.data,
    warnings: res.ok ? [] : [res.error || "Keepa history lookup failed"],
  };
}

/**
 * Cold-resolves a provider-prefixed product ID (e.g. serpapi-123, amz-B0..., fk-MOB...)
 * directly from its live provider when not found in disk cache or Supabase.
 */
export async function resolveProductFromProviders(
  rawId: string
): Promise<NormalizedProduct | null> {
  if (rawId.startsWith("serpapi-")) {
    const catalogId = rawId.slice("serpapi-".length);
    const serp = new SerpApiProvider();
    if (serp.isConfigured() && isProviderEnabled("serpapi") && /^\d+$/.test(catalogId)) {
      const res = await serp.getProductByCatalogId(catalogId);
      await logProviderCall("serpapi", "getProductByCatalogId", catalogId, res, res.data ? 1 : 0);
      if (res.ok && res.data) return res.data;
    }
    return null;
  }

  if (rawId.startsWith("amz-")) {
    const asin = rawId.slice("amz-".length);
    const amz = new AmazonCreatorsProvider();
    if (amz.isConfigured() && isProviderEnabled("amazon_creators")) {
      const res = await amz.searchProducts(asin, { limit: 1 });
      await logProviderCall("amazon_creators", "resolveByAsin", asin, res, res.data.length);
      if (res.ok && res.data[0]) return res.data[0];
    }
    return null;
  }

  if (rawId.startsWith("fk-")) {
    const fsn = rawId.slice("fk-".length);
    const fk = new FlipkartAffiliateProvider();
    if (fk.isConfigured() && isProviderEnabled("flipkart_affiliate")) {
      const res = await fk.getProductOffers({ fsn });
      await logProviderCall("flipkart_affiliate", "resolveByFsn", fsn, res, res.data.offers.length);
      const first = res.data.offers[0];
      if (res.ok && first) {
        return {
          id: rawId,
          slug: `${rawId}`,
          name: first.productTitle,
          brand: "Flipkart Product",
          model: fsn,
          category: "general",
          categoryName: "General",
          description: res.data.description || first.productTitle,
          imageUrl: res.data.galleryUrls?.[0] || "",
          galleryUrls: res.data.galleryUrls ?? [],
          identifiers: { fsn },
          variantAttributes: {},
          variantSignature: "base",
          specifications: res.data.specifications ?? {},
          highlights: [],
          rating: first.rating,
          reviewCount: first.reviewCount ?? 0,
          offers: res.data.offers,
          bestPrice: first.currentPrice,
          bestOriginalPrice: first.originalPrice,
          bestDiscountPercent: first.discountPercent,
          lowestPriceRetailer: first.retailerName,
          sellerCount: res.data.offers.length,
          currency: first.currency,
          priceStatus: first.priceStatus,
          isDemo: false,
          lastUpdatedAt: first.lastFetchedAt,
          sourceProviders: ["flipkart_affiliate"],
        };
      }
    }
    return null;
  }

  return null;
}
