import type {
  ProductProvider,
  ProviderCallResult,
} from "@/lib/providers/provider-interface";
import {
  buildVariantSignature,
  extractBrand,
  extractModelToken,
  extractVariantAttributes,
  inferCategoryFromText,
} from "@/lib/providers/product-matcher";
import {
  checkRateLimit,
  fetchWithTimeoutAndRetry,
} from "@/lib/providers/rate-limiter";
import type {
  NormalizedProduct,
  PriceHistoryPoint,
  ProductIdentifiers,
  RetailerOffer,
} from "@/lib/types/product";
import { sanitizeError, slugify } from "@/lib/utils";

/**
 * Keepa epoch: Keepa time is minutes since 2011-01-01T00:00:00Z (21564000 Unix minutes).
 */
const KEEPA_UNIX_MINUTE_OFFSET = 21564000;

export function keepaMinutesToIso(keepaMinutes: number): string {
  const unixMs = (keepaMinutes + KEEPA_UNIX_MINUTE_OFFSET) * 60 * 1000;
  return new Date(unixMs).toISOString();
}

export function keepaPriceToINR(keepaValue: number): number | null {
  if (!Number.isFinite(keepaValue) || keepaValue <= 0) return null;
  // Keepa stores prices in smallest currency unit (paise for INR -> divide by 100)
  return Number((keepaValue / 100).toFixed(2));
}

/**
 * Decodes Keepa's packed alternating [keepaTime, price, keepaTime, price, ...] array.
 */
export function decodeKeepaCsvHistory(
  csvSeries: number[] | null | undefined,
  retailerLabel = "Amazon.in"
): PriceHistoryPoint[] {
  if (!Array.isArray(csvSeries) || csvSeries.length < 2) return [];
  const points: PriceHistoryPoint[] = [];

  for (let i = 0; i + 1 < csvSeries.length; i += 2) {
    const keepaMin = csvSeries[i];
    const rawPrice = csvSeries[i + 1];
    const price = keepaPriceToINR(rawPrice);
    if (price === null) continue;
    points.push({
      recordedAt: keepaMinutesToIso(keepaMin),
      price,
      retailerName: retailerLabel,
      providerId: "keepa",
      sourceType: "keepa_historical",
      isDemo: false,
    });
  }

  return points;
}

interface KeepaProductRaw {
  asin?: string;
  title?: string;
  brand?: string;
  model?: string;
  description?: string;
  imagesCSV?: string;
  eanList?: string[];
  upcList?: string[];
  partNumber?: string;
  csv?: (number[] | null)[];
  stats?: {
    current?: number[];
  };
}

export class KeepaProvider implements ProductProvider {
  readonly id = "keepa" as const;
  readonly name = "Keepa API";
  readonly marketplace = "amazon.in (domain=10)";

  private getApiKey(): string | undefined {
    return process.env.KEEPA_API_KEY;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async searchProducts(): Promise<ProviderCallResult<NormalizedProduct[]>> {
    // Keepa /search requires dedicated search endpoint tokens; primary Keepa value is ASIN/EAN lookup + history + /deal.
    if (!this.isConfigured()) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "KEEPA_API_KEY is not configured.",
      };
    }

    return {
      ok: true,
      providerId: this.id,
      data: [],
      status: "success",
      durationMs: 0,
    };
  }

  async getProductOffers(
    identifiers: ProductIdentifiers
  ): Promise<
    ProviderCallResult<{
      offers: RetailerOffer[];
      specifications?: Record<string, string>;
      description?: string;
      galleryUrls?: string[];
      identifiers?: ProductIdentifiers;
    }>
  > {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "unconfigured",
        durationMs: 0,
        error: "KEEPA_API_KEY is not configured.",
      };
    }

    const code = identifiers.asin || identifiers.ean || identifiers.upc;
    if (!code) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "error",
        durationMs: 0,
        error: "ASIN, EAN, or UPC required for Keepa product lookup.",
      };
    }

    const rl = checkRateLimit("provider:keepa", 20, 60_000);
    if (!rl.allowed) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "rate_limited",
        durationMs: 0,
        error: `Keepa token rate limit reached; retry in ${Math.ceil(rl.retryAfterMs / 1000)}s.`,
      };
    }

    const params = new URLSearchParams({
      key: apiKey,
      domain: "10", // amazon.in
      stats: "90",
      history: "0",
    });
    if (identifiers.asin) params.set("asin", identifiers.asin);
    else params.set("code", code);

    const url = `https://api.keepa.com/product?${params.toString()}`;
    const started = Date.now();

    try {
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        url,
        { method: "GET" },
        { providerId: this.id, timeoutMs: 10_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: { offers: [] },
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `Keepa API HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        products?: KeepaProductRaw[];
        error?: { message?: string };
      };

      if (json.error?.message) {
        return {
          ok: false,
          providerId: this.id,
          data: { offers: [] },
          status: "error",
          httpStatus: response.status,
          durationMs,
          error: sanitizeError(json.error.message),
        };
      }

      const raw = json.products?.[0];
      if (!raw?.asin) {
        return {
          ok: true,
          providerId: this.id,
          data: { offers: [] },
          status: "success",
          httpStatus: response.status,
          durationMs,
        };
      }

      const currentArr = raw.stats?.current ?? [];
      // Keepa stats.current indices: 0=Amazon, 1=New 3P, 18=Buy Box
      const buyBoxPrice = keepaPriceToINR(currentArr[18] ?? -1);
      const amazonPrice = keepaPriceToINR(currentArr[0] ?? -1);
      const newPrice = keepaPriceToINR(currentArr[1] ?? -1);
      const currentPrice = buyBoxPrice ?? amazonPrice ?? newPrice;

      const images = (raw.imagesCSV || "")
        .split(",")
        .filter(Boolean)
        .map((img) => `https://m.media-amazon.com/images/I/${img}`);

      const now = new Date().toISOString();
      const offers: RetailerOffer[] = currentPrice
        ? [
            {
              id: `keepa-${raw.asin}`,
              retailerName: "Amazon.in (via Keepa)",
              retailerSlug: "amazon-in",
              retailerDomain: "amazon.in",
              productTitle: raw.title || raw.asin,
              listingIdentifier: raw.asin,
              productUrl: `https://www.amazon.in/dp/${raw.asin}`,
              currentPrice,
              originalPrice: null,
              currency: "INR",
              shippingCost: null,
              estimatedTotal: null,
              discountPercent: null,
              rating: null,
              reviewCount: null,
              availability: "in_stock",
              lastFetchedAt: now,
              sourceProvider: this.id,
              priceStatus: "verified_live",
              matchConfidence: 0.99,
              isDemo: false,
            },
          ]
        : [];

      return {
        ok: true,
        providerId: this.id,
        data: {
          offers,
          description: raw.description,
          galleryUrls: images,
          identifiers: {
            asin: raw.asin,
            ean: raw.eanList?.[0],
            upc: raw.upcList?.[0],
            mpn: raw.partNumber,
          },
        },
        status: "success",
        httpStatus: response.status,
        durationMs,
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "error",
        durationMs: Date.now() - started,
        error: sanitizeError(err),
      };
    }
  }

  async getPriceHistory(
    identifiers: ProductIdentifiers
  ): Promise<ProviderCallResult<PriceHistoryPoint[]>> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "KEEPA_API_KEY is not configured.",
      };
    }

    const code = identifiers.asin || identifiers.ean || identifiers.upc;
    if (!code) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "error",
        durationMs: 0,
        error: "ASIN, EAN, or UPC required to query Keepa price history.",
      };
    }

    const params = new URLSearchParams({
      key: apiKey,
      domain: "10",
      history: "1",
      days: "180",
    });
    if (identifiers.asin) params.set("asin", identifiers.asin);
    else params.set("code", code);

    const url = `https://api.keepa.com/product?${params.toString()}`;
    const started = Date.now();

    try {
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        url,
        { method: "GET" },
        { providerId: this.id, timeoutMs: 12_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: [],
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `Keepa history HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        products?: KeepaProductRaw[];
      };

      const product = json.products?.[0];
      const csv = product?.csv ?? [];
      // Prefer Buy Box (index 18), else Amazon direct (index 0), else Marketplace New (index 1)
      const buyBox = decodeKeepaCsvHistory(csv[18], "Amazon.in (Buy Box)");
      const amazon = decodeKeepaCsvHistory(csv[0], "Amazon.in");
      const new3p = decodeKeepaCsvHistory(csv[1], "Amazon.in Marketplace");

      const points = buyBox.length > 0 ? buyBox : amazon.length > 0 ? amazon : new3p;

      return {
        ok: true,
        providerId: this.id,
        data: points,
        status: "success",
        httpStatus: response.status,
        durationMs,
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "error",
        durationMs: Date.now() - started,
        error: sanitizeError(err),
      };
    }
  }

  async getDeals(): Promise<ProviderCallResult<NormalizedProduct[]>> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "KEEPA_API_KEY is not configured.",
      };
    }

    const selection = JSON.stringify({
      page: 0,
      domainId: 10,
      priceTypes: [0, 18],
      deltaPercentRange: [10, 80],
      isRangeEnabled: true,
      sortType: 4,
    });

    const url = `https://api.keepa.com/deal?key=${encodeURIComponent(
      apiKey
    )}&selection=${encodeURIComponent(selection)}`;
    const started = Date.now();

    try {
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        url,
        { method: "GET" },
        { providerId: this.id, timeoutMs: 10_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: [],
          status: "error",
          httpStatus: response.status,
          durationMs,
          error: `Keepa Deal API HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        deals?: {
          dr?: {
            asin?: string;
            title?: string;
            image?: string;
            current?: number[];
            avg?: number[][];
            deltaPercent?: number[][];
          }[];
        };
      };

      const now = new Date().toISOString();
      const deals: NormalizedProduct[] = (json.deals?.dr ?? [])
        .slice(0, 12)
        .filter((d) => Boolean(d.asin && d.title))
        .map((d) => {
          const title = d.title!.trim();
          const brand = extractBrand(title);
          const model = extractModelToken(title, brand);
          const category = inferCategoryFromText(title);
          const variantAttributes = extractVariantAttributes(title);
          const variantSignature = buildVariantSignature(variantAttributes);
          const currentPrice = keepaPriceToINR(d.current?.[0] ?? d.current?.[18] ?? -1);
          const avgPrice = keepaPriceToINR(d.avg?.[0]?.[1] ?? -1);
          const discountPercent =
            currentPrice !== null && avgPrice !== null && avgPrice > currentPrice
              ? Math.round(((avgPrice - currentPrice) / avgPrice) * 100)
              : null;

          const imageUrl = d.image
            ? `https://m.media-amazon.com/images/I/${d.image}`
            : "";

          const offer: RetailerOffer = {
            id: `keepa-deal-${d.asin}`,
            retailerName: "Amazon.in",
            retailerSlug: "amazon-in",
            retailerDomain: "amazon.in",
            productTitle: title,
            listingIdentifier: d.asin!,
            productUrl: `https://www.amazon.in/dp/${d.asin}`,
            currentPrice,
            originalPrice: avgPrice,
            currency: "INR",
            shippingCost: null,
            estimatedTotal: null,
            discountPercent,
            rating: null,
            reviewCount: null,
            availability: "in_stock",
            lastFetchedAt: now,
            sourceProvider: this.id,
            priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
            matchConfidence: 0.99,
            isDemo: false,
          };

          return {
            id: `amz-${d.asin}`,
            slug: slugify(`${title}-${d.asin}`),
            name: title,
            brand,
            model,
            category,
            categoryName: category.charAt(0).toUpperCase() + category.slice(1),
            description: title,
            imageUrl,
            galleryUrls: imageUrl ? [imageUrl] : [],
            identifiers: { asin: d.asin },
            variantAttributes,
            variantSignature,
            specifications: {},
            highlights: [],
            rating: null,
            reviewCount: 0,
            offers: [offer],
            bestPrice: currentPrice,
            bestOriginalPrice: avgPrice,
            bestDiscountPercent: discountPercent,
            lowestPriceRetailer: "Amazon.in",
            sellerCount: 1,
            currency: "INR",
            priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
            isDemo: false,
            lastUpdatedAt: now,
            sourceProviders: [this.id],
          };
        });

      return {
        ok: true,
        providerId: this.id,
        data: deals,
        status: "success",
        httpStatus: response.status,
        durationMs,
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "error",
        durationMs: Date.now() - started,
        error: sanitizeError(err),
      };
    }
  }
}
