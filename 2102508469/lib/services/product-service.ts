import {
  getConfiguredLiveProviders,
  getProviderConfigStatuses,
} from "@/lib/config/env";
import { classifyPriceFreshness, FRESHNESS_CONFIG } from "@/lib/config/freshness";
import {
  fetchLivePriceHistory,
  fetchLiveProductOffers,
  resolveProductFromProviders,
  searchLiveProviders,
} from "@/lib/providers/provider-registry";
import { recomputeProductAggregates } from "@/lib/providers/product-matcher";
import {
  getAllLiveProductsFromStore,
  getLiveHistoryFromStore,
  getLiveProductFromStore,
  saveLiveProductsToStore,
} from "@/lib/services/product-store";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  CategorySlug,
  NormalizedProduct,
  PriceHistoryPoint,
  PriceHistoryStats,
  ProviderId,
  RetailerOffer,
  SearchFilters,
  SearchResponse,
} from "@/lib/types/product";
import { slugify } from "@/lib/utils";

export function rememberLiveProducts(products: NormalizedProduct[]) {
  saveLiveProductsToStore(products);
}

async function persistLiveProductsToSupabase(products: NormalizedProduct[]) {
  const admin = createAdminClient();
  if (!admin || products.length === 0) return;

  for (const product of products) {
    if (product.isDemo) continue;
    try {
      const { data: upserted, error: prodErr } = await admin
        .from("products")
        .upsert(
          {
            slug: product.slug,
            name: product.name,
            brand: product.brand,
            model: product.model,
            variant_signature: product.variantSignature,
            category_slug: product.category,
            description: product.description,
            primary_image_url: product.imageUrl || null,
            gallery_urls: product.galleryUrls,
            rating: product.rating,
            review_count: product.reviewCount,
            best_price: product.bestPrice,
            best_original_price: product.bestOriginalPrice,
            currency: product.currency,
            is_demo: false,
            data_source: product.sourceProviders[0] || "live",
            last_synced_at: product.lastUpdatedAt,
          },
          { onConflict: "slug" }
        )
        .select("id")
        .single();

      if (prodErr || !upserted?.id) continue;
      const dbProductId = upserted.id as string;

      if (
        Object.keys(product.specifications).length > 0 ||
        product.highlights.length > 0
      ) {
        await admin.from("product_specifications").upsert(
          {
            product_id: dbProductId,
            specs: product.specifications,
            highlights: product.highlights,
            warranty: product.warranty ?? null,
            source_provider: product.sourceProviders[0] ?? null,
          },
          { onConflict: "product_id" }
        );
      }

      const idPairs: [string, string | undefined][] = [
        ["gtin", product.identifiers.gtin],
        ["ean", product.identifiers.ean],
        ["upc", product.identifiers.upc],
        ["mpn", product.identifiers.mpn],
        ["asin", product.identifiers.asin],
        ["fsn", product.identifiers.fsn],
        ["google_product_id", product.identifiers.googleProductId],
        ["ebay_item_id", product.identifiers.ebayItemId],
      ];
      for (const [type, val] of idPairs) {
        if (!val) continue;
        await admin.from("product_identifiers").upsert(
          {
            product_id: dbProductId,
            identifier_type: type,
            identifier_value: val,
            verified: true,
          },
          { onConflict: "identifier_type,identifier_value" }
        );
      }

      for (const offer of product.offers) {
        if (offer.isDemo || offer.sourceProvider === "demo") continue;
        await admin.from("product_offers").upsert(
          {
            product_id: dbProductId,
            retailer_name: offer.retailerName,
            retailer_slug: offer.retailerSlug,
            provider_id: offer.sourceProvider,
            listing_identifier: offer.listingIdentifier,
            product_title: offer.productTitle,
            product_url: offer.productUrl,
            affiliate_url: offer.affiliateUrl ?? null,
            current_price: offer.currentPrice,
            original_price: offer.originalPrice,
            currency: offer.currency,
            shipping_cost: offer.shippingCost,
            estimated_total: offer.estimatedTotal,
            discount_percent: offer.discountPercent,
            rating: offer.rating,
            review_count: offer.reviewCount,
            availability: offer.availability,
            delivery_estimate: offer.deliveryEstimate ?? null,
            price_status: offer.priceStatus,
            match_confidence: offer.matchConfidence,
            uncertain_match: Boolean(offer.uncertainMatch),
            is_demo: false,
            last_fetched_at: offer.lastFetchedAt,
          },
          { onConflict: "product_id,provider_id,listing_identifier" }
        );

        if (offer.currentPrice !== null) {
          await admin.from("price_history").insert({
            product_id: dbProductId,
            retailer_name: offer.retailerName,
            provider_id: offer.sourceProvider,
            price: offer.currentPrice,
            original_price: offer.originalPrice,
            currency: offer.currency,
            source_type: "verified_snapshot",
            is_demo: false,
            recorded_at: offer.lastFetchedAt,
          });
        }
      }
    } catch {
      // Non-blocking DB persistence (disk store remains authoritative fallback)
    }
  }
}

async function querySupabaseCatalog(query: string): Promise<NormalizedProduct[]> {
  const admin = createAdminClient();
  if (!admin) return [];

  try {
    let builder = admin
      .from("products")
      .select(
        `
        *,
        product_specifications (specs, highlights, warranty),
        product_identifiers (identifier_type, identifier_value),
        product_offers (*)
      `
      )
      .eq("is_demo", false)
      .order("last_synced_at", { ascending: false })
      .limit(30);

    if (query.trim()) {
      builder = builder.ilike("name", `%${query.trim()}%`);
    }

    const { data, error } = await builder;
    if (error || !data) return [];

    return data.map((row) => mapSupabaseRowToProduct(row));
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSupabaseRowToProduct(row: any): NormalizedProduct {
  const specsRow = Array.isArray(row.product_specifications)
    ? row.product_specifications[0]
    : row.product_specifications;

  const identifiers: NormalizedProduct["identifiers"] = {};
  for (const ident of row.product_identifiers ?? []) {
    if (ident.identifier_type === "gtin") identifiers.gtin = ident.identifier_value;
    if (ident.identifier_type === "ean") identifiers.ean = ident.identifier_value;
    if (ident.identifier_type === "upc") identifiers.upc = ident.identifier_value;
    if (ident.identifier_type === "mpn") identifiers.mpn = ident.identifier_value;
    if (ident.identifier_type === "asin") identifiers.asin = ident.identifier_value;
    if (ident.identifier_type === "fsn") identifiers.fsn = ident.identifier_value;
    if (ident.identifier_type === "google_product_id")
      identifiers.googleProductId = ident.identifier_value;
    if (ident.identifier_type === "ebay_item_id")
      identifiers.ebayItemId = ident.identifier_value;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const offers: RetailerOffer[] = (row.product_offers ?? []).map((o: any) => {
    const price = o.current_price !== null ? Number(o.current_price) : null;
    const freshness = classifyPriceFreshness({
      lastFetchedAt: o.last_fetched_at,
      isDemo: false,
      currentPrice: price,
      fromCache: true,
    });
    return {
      id: o.id,
      retailerName: o.retailer_name,
      retailerSlug: o.retailer_slug,
      productTitle: o.product_title,
      listingIdentifier: o.listing_identifier,
      productUrl: o.product_url,
      affiliateUrl: o.affiliate_url ?? undefined,
      currentPrice: price,
      originalPrice: o.original_price !== null ? Number(o.original_price) : null,
      currency: o.currency || "INR",
      shippingCost: o.shipping_cost !== null ? Number(o.shipping_cost) : null,
      estimatedTotal:
        o.estimated_total !== null ? Number(o.estimated_total) : null,
      discountPercent:
        o.discount_percent !== null ? Number(o.discount_percent) : null,
      rating: o.rating !== null ? Number(o.rating) : null,
      reviewCount: o.review_count ?? null,
      availability: o.availability || "unknown",
      deliveryEstimate: o.delivery_estimate ?? undefined,
      lastFetchedAt: o.last_fetched_at,
      sourceProvider: o.provider_id as ProviderId,
      priceStatus: freshness.status,
      freshnessLabel: freshness.label,
      matchConfidence: Number(o.match_confidence ?? 1),
      uncertainMatch: Boolean(o.uncertain_match),
      isDemo: false,
    };
  });

  const category = (row.category_slug || "general") as CategorySlug;
  const externalId = identifiers.googleProductId
    ? `serpapi-${identifiers.googleProductId}`
    : identifiers.asin
      ? `amz-${identifiers.asin}`
      : identifiers.fsn
        ? `fk-${identifiers.fsn}`
        : (row.id as string);

  return recomputeProductAggregates({
    id: externalId,
    slug: row.slug,
    name: row.name,
    brand: row.brand || "Unknown",
    model: row.model || "",
    category,
    categoryName: category.charAt(0).toUpperCase() + category.slice(1),
    description: row.description || "",
    imageUrl: row.primary_image_url || "",
    galleryUrls: Array.isArray(row.gallery_urls) ? row.gallery_urls : [],
    identifiers,
    variantAttributes: {},
    variantSignature: row.variant_signature || "base",
    specifications: specsRow?.specs ?? {},
    highlights: specsRow?.highlights ?? [],
    warranty: specsRow?.warranty ?? undefined,
    rating: row.rating !== null ? Number(row.rating) : null,
    reviewCount: row.review_count ?? 0,
    offers,
    bestPrice: row.best_price !== null ? Number(row.best_price) : null,
    bestOriginalPrice:
      row.best_original_price !== null ? Number(row.best_original_price) : null,
    bestDiscountPercent: null,
    lowestPriceRetailer: null,
    sellerCount: offers.length,
    currency: row.currency || "INR",
    priceStatus: offers[0]?.priceStatus ?? "cached",
    isDemo: false,
    lastUpdatedAt: row.last_synced_at || row.updated_at,
    sourceProviders: [(row.data_source || "serpapi") as ProviderId],
  });
}

const QUERY_FILLER_WORDS = new Set([
  "best",
  "good",
  "top",
  "under",
  "below",
  "within",
  "above",
  "over",
  "for",
  "with",
  "and",
  "the",
  "in",
  "india",
  "rs",
  "inr",
  "price",
  "k",
]);

function extractBudgetMaxFromQuery(query: string): number | undefined {
  const lower = query.toLowerCase();
  const kMatch = lower.match(
    /(?:under|below|within|upto|up to|max)\s*₹?\s*(\d{1,3})\s*k\b/
  );
  if (kMatch) return Number.parseInt(kMatch[1], 10) * 1000;
  const numMatch = lower.match(
    /(?:under|below|within|upto|up to|max)\s*₹?\s*([\d,]{4,7})\b/
  );
  if (numMatch) return Number.parseInt(numMatch[1].replace(/,/g, ""), 10);
  return undefined;
}

function computeQueryRelevanceScore(
  product: NormalizedProduct,
  query: string
): number {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0 && !QUERY_FILLER_WORDS.has(t));

  const budgetMax = extractBudgetMaxFromQuery(query);
  const meaningfulTokens = tokens.filter((t) =>
    budgetMax && Number(t) === budgetMax ? false : true
  );

  if (meaningfulTokens.length === 0) return 0;

  const titleLower = product.name.toLowerCase();
  const haystack = `${titleLower} ${product.brand.toLowerCase()} ${product.model.toLowerCase()} ${product.variantSignature.toLowerCase()}`;

  let hits = 0;
  let titleHits = 0;
  for (const tok of meaningfulTokens) {
    if (haystack.includes(tok)) hits++;
    if (titleLower.includes(tok)) titleHits++;
  }

  const ratio = hits / meaningfulTokens.length;
  const titleRatio = titleHits / meaningfulTokens.length;
  return ratio * 60 + titleRatio * 40;
}

function applyFiltersAndSort(
  products: NormalizedProduct[],
  filters: SearchFilters,
  options?: { skipKeywordFilter?: boolean }
): NormalizedProduct[] {
  let result = [...products];
  const q = filters.query.trim().toLowerCase();
  const parsedMaxBudget =
    filters.maxPrice ?? (q ? extractBudgetMaxFromQuery(q) : undefined);

  if (q && !options?.skipKeywordFilter) {
    const terms = q
      .split(/\s+/)
      .filter(
        (t) => t.length > 1 && !QUERY_FILLER_WORDS.has(t) && !/^\d+$/.test(t)
      );
    if (terms.length > 0) {
      result = result.filter((p) => {
        const haystack = `${p.name} ${p.brand} ${p.model} ${p.categoryName} ${p.description} ${Object.values(
          p.specifications
        ).join(" ")}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      });
    }
  }

  if (q && options?.skipKeywordFilter && result.length > 0) {
    const scored = result.map((p) => ({
      product: p,
      score: computeQueryRelevanceScore(p, q),
    }));
    const strongMatches = scored.filter((s) => s.score >= 50);
    if (strongMatches.length > 0) {
      result = strongMatches.map((s) => s.product);
    }
  }

  if (filters.category && filters.category !== "all") {
    result = result.filter(
      (p) => p.category.toLowerCase() === filters.category!.toLowerCase()
    );
  }

  if (filters.brand && filters.brand !== "all") {
    result = result.filter(
      (p) => p.brand.toLowerCase() === filters.brand!.toLowerCase()
    );
  }

  if (typeof filters.minPrice === "number") {
    result = result.filter(
      (p) => p.bestPrice !== null && p.bestPrice >= filters.minPrice!
    );
  }

  if (typeof parsedMaxBudget === "number") {
    result = result.filter(
      (p) => p.bestPrice !== null && p.bestPrice <= parsedMaxBudget
    );
  }

  if (typeof filters.minRating === "number") {
    result = result.filter(
      (p) => p.rating !== null && p.rating >= filters.minRating!
    );
  }

  if (typeof filters.minDiscount === "number") {
    result = result.filter(
      (p) =>
        p.bestDiscountPercent !== null &&
        p.bestDiscountPercent >= filters.minDiscount!
    );
  }

  if (filters.retailer && filters.retailer !== "all") {
    const target = filters.retailer.toLowerCase();
    result = result.filter((p) =>
      p.offers.some(
        (o) =>
          o.retailerSlug.toLowerCase() === target ||
          o.retailerName.toLowerCase() === target
      )
    );
  }

  if (filters.availability && filters.availability !== "all") {
    result = result.filter((p) =>
      p.offers.some((o) => o.availability === filters.availability)
    );
  }

  const sort = filters.sort ?? "relevance";
  result.sort((a, b) => {
    switch (sort) {
      case "price_asc":
        return (a.bestPrice ?? Infinity) - (b.bestPrice ?? Infinity);
      case "price_desc":
        return (b.bestPrice ?? -1) - (a.bestPrice ?? -1);
      case "rating":
        return (b.rating ?? 0) - (a.rating ?? 0);
      case "discount":
        return (b.bestDiscountPercent ?? 0) - (a.bestDiscountPercent ?? 0);
      case "popularity":
        return b.reviewCount - a.reviewCount;
      case "newest":
        return b.lastUpdatedAt.localeCompare(a.lastUpdatedAt);
      default:
        return q
          ? computeQueryRelevanceScore(b, q) - computeQueryRelevanceScore(a, q)
          : 0;
    }
  });

  return result;
}

export async function searchProductsCatalog(
  filters: SearchFilters
): Promise<SearchResponse> {
  const configuredProviders = getConfiguredLiveProviders();
  const statuses = getProviderConfigStatuses();
  const unconfiguredProviders = statuses
    .filter((s) => !s.configured)
    .map((s) => ({
      id: s.id,
      name: s.name,
      reason: `Missing ${s.missingEnvVars.join(", ")}`,
    }));

  const warnings: string[] = [];
  let liveProducts: NormalizedProduct[] = [];
  let fromCache = false;

  // 1. Live provider search when query is provided (or category browse with no cached catalog yet)
  if (filters.query.trim() && configuredProviders.length > 0) {
    const liveRes = await searchLiveProviders(filters.query, {
      limit: 20,
      category: filters.category,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    });
    liveProducts = liveRes.products;
    fromCache = liveRes.fromCache;
    warnings.push(...liveRes.warnings);

    // Save to cross-worker persistent store AND await Supabase persistence
    rememberLiveProducts(liveProducts);
    await persistLiveProductsToSupabase(liveProducts);
  }

  // 2. Query cached/persisted live products from Supabase + disk store (strictly non-demo)
  const dbProducts = await querySupabaseCatalog(filters.query);
  if (dbProducts.length > 0) {
    rememberLiveProducts(dbProducts);
  }

  const combinedLive = [...liveProducts];
  const seenIds = new Set(combinedLive.map((p) => p.id));
  const seenSlugs = new Set(combinedLive.map((p) => p.slug));

  for (const dbProd of dbProducts) {
    if (!seenIds.has(dbProd.id) && !seenSlugs.has(dbProd.slug)) {
      combinedLive.push(dbProd);
      seenIds.add(dbProd.id);
      seenSlugs.add(dbProd.slug);
    }
  }

  if (!filters.query.trim()) {
    for (const cachedProd of getAllLiveProductsFromStore()) {
      if (!seenIds.has(cachedProd.id) && !seenSlugs.has(cachedProd.slug)) {
        const fresh = classifyPriceFreshness({
          lastFetchedAt: cachedProd.lastUpdatedAt,
          isDemo: false,
          currentPrice: cachedProd.bestPrice,
          fromCache: true,
        });
        combinedLive.push({
          ...cachedProd,
          priceStatus: fresh.status,
          offers: cachedProd.offers.map((o) => {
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
        });
        seenIds.add(cachedProd.id);
        seenSlugs.add(cachedProd.slug);
      }
    }
  }

  // Strict live-only mode: NEVER fall back to demo products
  const pool = combinedLive;
  const dataMode: SearchResponse["dataMode"] =
    configuredProviders.length === 0
      ? "unconfigured"
      : pool.length > 0
        ? fromCache
          ? "mixed"
          : "live"
        : "live";

  if (configuredProviders.length === 0) {
    warnings.push(
      "No live product-data provider is configured. Add SERPAPI_API_KEY in .env.local to retrieve real Indian marketplace prices."
    );
  }

  const filtered = applyFiltersAndSort(pool, filters, {
    skipKeywordFilter: liveProducts.length > 0,
  });
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(48, Math.max(1, filters.limit ?? 12));
  const paged = filtered.slice((page - 1) * limit, page * limit);

  const brands = Array.from(new Set(pool.map((p) => p.brand))).sort();
  const categoriesMap = new Map<string, string>();
  for (const p of pool) {
    categoriesMap.set(p.category, p.categoryName);
  }
  const retailers = Array.from(
    new Set(pool.flatMap((p) => p.offers.map((o) => o.retailerName)))
  ).sort();
  const prices = pool
    .map((p) => p.bestPrice)
    .filter((v): v is number => v !== null);

  return {
    products: paged,
    total: filtered.length,
    page,
    limit,
    facets: {
      brands,
      categories: Array.from(categoriesMap.entries()).map(([slug, name]) => ({
        slug,
        name,
      })),
      retailers,
      priceRange: {
        min: prices.length > 0 ? Math.min(...prices) : 0,
        max: prices.length > 0 ? Math.max(...prices) : 0,
      },
    },
    dataMode,
    activeProviders: configuredProviders,
    unconfiguredProviders,
    warnings,
  };
}

function parseProviderIdentifierFromId(idOrSlug: string): {
  type?: string;
  value?: string;
} {
  if (idOrSlug.startsWith("serpapi-")) {
    return {
      type: "google_product_id",
      value: idOrSlug.slice("serpapi-".length),
    };
  }
  if (idOrSlug.startsWith("amz-")) {
    return { type: "asin", value: idOrSlug.slice("amz-".length) };
  }
  if (idOrSlug.startsWith("fk-")) {
    return { type: "fsn", value: idOrSlug.slice("fk-".length) };
  }
  if (idOrSlug.startsWith("ebay-")) {
    return { type: "ebay_item_id", value: idOrSlug.slice("ebay-".length) };
  }
  return {};
}

async function enrichProductOffersIfNeeded(
  product: NormalizedProduct
): Promise<NormalizedProduct> {
  const ageMs = Date.now() - new Date(product.lastUpdatedAt).getTime();
  const isOlderThanFreshThreshold =
    Number.isNaN(ageMs) || ageMs > FRESHNESS_CONFIG.RECENT_MS;

  const hasLookupIdentifiers = Boolean(
    product.identifiers.immersivePageToken ||
      product.identifiers.googleProductId ||
      product.identifiers.asin ||
      product.identifiers.fsn
  );

  if (hasLookupIdentifiers && (product.offers.length <= 1 || isOlderThanFreshThreshold)) {
    const enriched = await fetchLiveProductOffers(product.identifiers, {
      forceRefresh: isOlderThanFreshThreshold,
    });
    if (enriched.offers.length > 0) {
      const merged = recomputeProductAggregates({
        ...product,
        description: enriched.description || product.description,
        specifications: {
          ...product.specifications,
          ...enriched.specifications,
        },
        galleryUrls:
          enriched.galleryUrls.length > 0
            ? enriched.galleryUrls
            : product.galleryUrls,
        offers: (() => {
          const byRetailer = new Map<string, RetailerOffer>();
          for (const o of product.offers) byRetailer.set(o.retailerSlug, o);
          for (const o of enriched.offers) byRetailer.set(o.retailerSlug, o);
          return Array.from(byRetailer.values());
        })(),
        priceStatus: enriched.fromCache ? "cached" : "verified_live",
        lastUpdatedAt: enriched.fromCache
          ? product.lastUpdatedAt
          : new Date().toISOString(),
      });
      rememberLiveProducts([merged]);
      await persistLiveProductsToSupabase([merged]);
      return merged;
    }
  }

  // Recompute honest freshness labels when returning cached store record
  const fresh = classifyPriceFreshness({
    lastFetchedAt: product.lastUpdatedAt,
    isDemo: false,
    currentPrice: product.bestPrice,
    fromCache: true,
  });

  return {
    ...product,
    priceStatus: fresh.status,
    offers: product.offers.map((o) => {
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
}

export async function getProductById(
  idOrSlug: string
): Promise<NormalizedProduct | null> {
  // 1. Check cross-worker globalThis + persistent disk product store
  const stored = getLiveProductFromStore(idOrSlug);
  if (stored && !stored.isDemo) {
    return enrichProductOffersIfNeeded(stored);
  }

  // 2. Check Supabase DB by UUID, slug, or provider identifier (google_product_id, asin, fsn)
  const admin = createAdminClient();
  if (admin) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrSlug
      );

    const { data: directRow } = await admin
      .from("products")
      .select(
        `
        *,
        product_specifications (specs, highlights, warranty),
        product_identifiers (identifier_type, identifier_value),
        product_offers (*)
      `
      )
      .eq("is_demo", false)
      .or(isUuid ? `id.eq.${idOrSlug},slug.eq.${idOrSlug}` : `slug.eq.${idOrSlug}`)
      .maybeSingle();

    if (directRow) {
      const mapped = mapSupabaseRowToProduct(directRow);
      rememberLiveProducts([mapped]);
      return enrichProductOffersIfNeeded(mapped);
    }

    const parsedIdent = parseProviderIdentifierFromId(idOrSlug);
    if (parsedIdent.type && parsedIdent.value) {
      const { data: identRow } = await admin
        .from("product_identifiers")
        .select("product_id")
        .eq("identifier_type", parsedIdent.type)
        .eq("identifier_value", parsedIdent.value)
        .maybeSingle();

      if (identRow?.product_id) {
        const { data: prodRow } = await admin
          .from("products")
          .select(
            `
            *,
            product_specifications (specs, highlights, warranty),
            product_identifiers (identifier_type, identifier_value),
            product_offers (*)
          `
          )
          .eq("id", identRow.product_id)
          .eq("is_demo", false)
          .maybeSingle();

        if (prodRow) {
          const mapped = mapSupabaseRowToProduct(prodRow);
          rememberLiveProducts([mapped]);
          return enrichProductOffersIfNeeded(mapped);
        }
      }
    }
  }

  // 3. Cold provider-based resolution (supports /products/serpapi-..., /products/amz-..., /products/fk-...)
  const resolved = await resolveProductFromProviders(idOrSlug);
  if (resolved) {
    rememberLiveProducts([resolved]);
    await persistLiveProductsToSupabase([resolved]);
    return resolved;
  }

  return null;
}

export async function refreshProductById(idOrSlug: string): Promise<{
  product: NormalizedProduct | null;
  refreshed: boolean;
  warnings: string[];
}> {
  const product = await getProductById(idOrSlug);
  if (!product) {
    return { product: null, refreshed: false, warnings: ["Product not found."] };
  }

  const enriched = await fetchLiveProductOffers(product.identifiers, {
    forceRefresh: true,
  });
  if (enriched.offers.length === 0) {
    return {
      product,
      refreshed: false,
      warnings:
        enriched.warnings.length > 0
          ? enriched.warnings
          : ["No new offers returned by configured live providers."],
    };
  }

  const updated = recomputeProductAggregates({
    ...product,
    description: enriched.description || product.description,
    specifications: {
      ...product.specifications,
      ...enriched.specifications,
    },
    galleryUrls:
      enriched.galleryUrls.length > 0 ? enriched.galleryUrls : product.galleryUrls,
    offers: enriched.offers,
    priceStatus: "verified_live",
    lastUpdatedAt: new Date().toISOString(),
  });

  rememberLiveProducts([updated]);
  await persistLiveProductsToSupabase([updated]);

  return {
    product: updated,
    refreshed: true,
    warnings: enriched.warnings,
  };
}

export async function getProductPriceHistory(idOrSlug: string): Promise<{
  points: PriceHistoryPoint[];
  stats: PriceHistoryStats;
  warnings: string[];
}> {
  const product = await getProductById(idOrSlug);
  if (!product) {
    return {
      points: [],
      stats: {
        currentPrice: null,
        lowestPrice: null,
        highestPrice: null,
        averagePrice: null,
        trend: "insufficient_data",
        recentDropPercent: null,
        sourceLabel: "Unavailable",
        isDemo: false,
      },
      warnings: ["Product not found."],
    };
  }

  const warnings: string[] = [];
  let points: PriceHistoryPoint[] = [];
  let sourceLabel = "Verified Timestamped Provider Snapshots";

  // 1. Optional Keepa live history if configured & enabled
  const keepaRes = await fetchLivePriceHistory(product.identifiers);
  if (keepaRes.points.length > 0) {
    points = keepaRes.points;
    sourceLabel = "Keepa API Historical Data (amazon.in)";
  } else {
    warnings.push(...keepaRes.warnings);
  }

  // 2. Load verified timestamped snapshots stored in Supabase
  if (points.length === 0) {
    const admin = createAdminClient();
    if (admin) {
      const { data: prodRow } = await admin
        .from("products")
        .select("id")
        .eq("slug", product.slug)
        .maybeSingle();

      if (prodRow?.id) {
        const { data: historyRows } = await admin
          .from("price_history")
          .select("*")
          .eq("product_id", prodRow.id)
          .eq("is_demo", false)
          .order("recorded_at", { ascending: true })
          .limit(200);

        if (historyRows && historyRows.length > 0) {
          points = historyRows.map((h) => ({
            recordedAt: h.recorded_at,
            price: Number(h.price),
            originalPrice: h.original_price ? Number(h.original_price) : null,
            retailerName: h.retailer_name,
            providerId: h.provider_id as ProviderId,
            sourceType: h.source_type,
            isDemo: false,
          }));
        }
      }
    }
  }

  // 3. Fallback to persistent store collected live provider snapshots
  if (points.length === 0) {
    const runtimeSnapshots = getLiveHistoryFromStore(product.id);
    if (runtimeSnapshots.length > 0) {
      points = runtimeSnapshots;
      sourceLabel = "Verified Live Provider Snapshots (SerpApi)";
    }
  }

  return {
    points,
    stats: computeHistoryStats(points, product.bestPrice, sourceLabel),
    warnings,
  };
}

function computeHistoryStats(
  points: PriceHistoryPoint[],
  currentPrice: number | null,
  sourceLabel: string
): PriceHistoryStats {
  if (points.length === 0) {
    return {
      currentPrice,
      lowestPrice: currentPrice,
      highestPrice: currentPrice,
      averagePrice: currentPrice,
      trend: "insufficient_data",
      recentDropPercent: null,
      sourceLabel,
      isDemo: false,
    };
  }

  const prices = points.map((p) => p.price);
  const lowestPrice = Math.min(...prices);
  const highestPrice = Math.max(...prices);
  const averagePrice = Math.round(
    prices.reduce((acc, v) => acc + v, 0) / prices.length
  );

  const latest = points[points.length - 1]?.price ?? currentPrice;
  const previous = points.length >= 2 ? points[points.length - 2].price : latest;

  let trend: PriceHistoryStats["trend"] = "stable";
  if (points.length < 2) {
    trend = "insufficient_data";
  } else if (latest !== null && previous !== null) {
    if (latest < previous * 0.98) trend = "falling";
    else if (latest > previous * 1.02) trend = "rising";
  }

  const recentDropPercent =
    latest !== null && highestPrice > latest
      ? Math.round(((highestPrice - latest) / highestPrice) * 100)
      : null;

  return {
    currentPrice: currentPrice ?? latest,
    lowestPrice,
    highestPrice,
    averagePrice,
    trend,
    recentDropPercent,
    sourceLabel,
    isDemo: false,
  };
}

export async function getDealsCatalog(category?: string): Promise<{
  deals: NormalizedProduct[];
  dataMode: "live" | "unconfigured";
  warnings: string[];
}> {
  const res = await searchProductsCatalog({
    query: "",
    category,
    sort: "discount",
    limit: 24,
  });

  const deals = res.products.filter((p) => (p.bestDiscountPercent ?? 0) > 0);

  return {
    deals,
    dataMode: res.dataMode === "unconfigured" ? "unconfigured" : "live",
    warnings: res.warnings,
  };
}

export function getSuggestedSearchQueries(): string[] {
  return [
    "Apple iPhone 16 128GB",
    "OnePlus 13R 256GB",
    "Samsung Galaxy S25",
    "MacBook Air M3",
    "Sony WH-1000XM5",
    "laptop under 80000",
  ];
}

export function getPopularCategories() {
  return [
    { slug: "smartphones", name: "Smartphones", countLabel: "5G & Flagships" },
    { slug: "laptops", name: "Laptops", countLabel: "Coding & Gaming" },
    { slug: "headphones", name: "Headphones", countLabel: "ANC & Studio" },
    { slug: "monitors", name: "Monitors", countLabel: "QHD & 4K" },
    { slug: "tablets", name: "Tablets", countLabel: "iPads & Android" },
    { slug: "smartwatches", name: "Smartwatches", countLabel: "Wearables" },
    { slug: "cameras", name: "Cameras", countLabel: "Mirrorless" },
    { slug: "appliances", name: "Appliances", countLabel: "Smart Home" },
  ];
}

export function normalizeSlugKey(value: string): string {
  return slugify(value);
}
