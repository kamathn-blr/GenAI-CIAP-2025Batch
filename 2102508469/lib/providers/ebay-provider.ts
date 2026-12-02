import type {
  ProductProvider,
  ProviderCallResult,
  ProviderSearchOptions,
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
  ProductIdentifiers,
  RetailerOffer,
} from "@/lib/types/product";
import { sanitizeError, slugify } from "@/lib/utils";

interface EbayTokenCache {
  accessToken: string;
  expiresAtMs: number;
}

let ebayTokenCache: EbayTokenCache | null = null;

/**
 * eBay Browse API adapter.
 * Note: EBAY_IN is retired in eBay's modern Buy/Browse REST APIs, so this adapter
 * targets EBAY_US for international cross-border price reference only.
 */
export class EbayBrowseProvider implements ProductProvider {
  readonly id = "ebay_browse" as const;
  readonly name = "eBay Browse API";
  readonly marketplace = "EBAY_US (International)";

  isConfigured(): boolean {
    return Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
  }

  private async getAccessToken(): Promise<string> {
    if (ebayTokenCache && Date.now() < ebayTokenCache.expiresAtMs - 60_000) {
      return ebayTokenCache.accessToken;
    }
    const clientId = process.env.EBAY_CLIENT_ID;
    const clientSecret = process.env.EBAY_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error("EBAY_CLIENT_ID or EBAY_CLIENT_SECRET missing.");
    }

    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope",
    });

    const { response } = await fetchWithTimeoutAndRetry(
      "https://api.ebay.com/identity/v1/oauth2/token",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
      { providerId: this.id, timeoutMs: 8_000, retries: 1 }
    );

    if (!response.ok) {
      throw new Error(`eBay OAuth failed with HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) {
      throw new Error("eBay OAuth response missing access_token");
    }

    ebayTokenCache = {
      accessToken: json.access_token,
      expiresAtMs: Date.now() + (json.expires_in ?? 7200) * 1000,
    };

    return ebayTokenCache.accessToken;
  }

  async searchProducts(
    query: string,
    options: ProviderSearchOptions = {}
  ): Promise<ProviderCallResult<NormalizedProduct[]>> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "EBAY_CLIENT_ID or EBAY_CLIENT_SECRET missing.",
      };
    }

    const rl = checkRateLimit("provider:ebay", 60, 60_000);
    if (!rl.allowed) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "rate_limited",
        durationMs: 0,
        error: `Rate limit reached; retry in ${Math.ceil(rl.retryAfterMs / 1000)}s.`,
      };
    }

    const started = Date.now();
    try {
      const token = await this.getAccessToken();
      const params = new URLSearchParams({
        q: query,
        limit: String(Math.min(options.limit ?? 8, 20)),
      });

      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        `https://api.ebay.com/buy/browse/v1/item_summary/search?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
          },
        },
        { providerId: this.id, timeoutMs: 8_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: [],
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `eBay Browse API HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        itemSummaries?: {
          itemId?: string;
          title?: string;
          itemWebUrl?: string;
          image?: { imageUrl?: string };
          price?: { value?: string; currency?: string };
          shippingOptions?: { shippingCost?: { value?: string; currency?: string } }[];
        }[];
      };

      const now = new Date().toISOString();
      const products: NormalizedProduct[] = (json.itemSummaries ?? [])
        .filter((i) => Boolean(i.itemId && i.title))
        .map((item) => {
          const title = item.title!.trim();
          const brand = extractBrand(title);
          const model = extractModelToken(title, brand);
          const category = inferCategoryFromText(title);
          const variantAttributes = extractVariantAttributes(title);
          const variantSignature = buildVariantSignature(variantAttributes);

          const price = item.price?.value ? Number.parseFloat(item.price.value) : null;
          const currency = item.price?.currency || "USD";
          const rawShipping = item.shippingOptions?.[0]?.shippingCost?.value;
          const shippingCost =
            rawShipping !== undefined ? Number.parseFloat(rawShipping) : null;
          const estimatedTotal =
            price !== null && shippingCost !== null ? price + shippingCost : null;

          const offer: RetailerOffer = {
            id: `ebay-${item.itemId}`,
            retailerName: "eBay Global",
            retailerSlug: "ebay-global",
            retailerDomain: "ebay.com",
            productTitle: title,
            listingIdentifier: item.itemId!,
            productUrl: item.itemWebUrl || "https://www.ebay.com",
            currentPrice: price,
            originalPrice: null,
            currency,
            shippingCost,
            estimatedTotal,
            discountPercent: null,
            rating: null,
            reviewCount: null,
            availability: price !== null ? "in_stock" : "unknown",
            lastFetchedAt: now,
            sourceProvider: this.id,
            priceStatus: price !== null ? "verified_live" : "unavailable",
            matchConfidence: 1,
            isDemo: false,
          };

          return {
            id: `ebay-${slugify(item.itemId!)}`,
            slug: slugify(`${title}-${item.itemId}`),
            name: title,
            brand,
            model,
            category,
            categoryName: category.charAt(0).toUpperCase() + category.slice(1),
            description: `${title} (International eBay US listing)`,
            imageUrl: item.image?.imageUrl || "",
            galleryUrls: item.image?.imageUrl ? [item.image.imageUrl] : [],
            identifiers: { ebayItemId: item.itemId },
            variantAttributes,
            variantSignature,
            specifications: {},
            highlights: ["International cross-border reference"],
            rating: null,
            reviewCount: 0,
            offers: [offer],
            bestPrice: price,
            bestOriginalPrice: null,
            bestDiscountPercent: null,
            lowestPriceRetailer: "eBay Global",
            sellerCount: 1,
            currency,
            priceStatus: price !== null ? "verified_live" : "unavailable",
            isDemo: false,
            lastUpdatedAt: now,
            sourceProviders: [this.id],
          };
        });

      return {
        ok: true,
        providerId: this.id,
        data: products,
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
    if (!this.isConfigured() || !identifiers.ebayItemId) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: this.isConfigured() ? "error" : "unconfigured",
        durationMs: 0,
        error: "eBay credentials or ebayItemId missing.",
      };
    }

    const started = Date.now();
    try {
      const token = await this.getAccessToken();
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        `https://api.ebay.com/buy/browse/v1/item/${encodeURIComponent(
          identifiers.ebayItemId
        )}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
          },
        },
        { providerId: this.id, timeoutMs: 8_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: { offers: [] },
          status: "error",
          httpStatus: response.status,
          durationMs,
          error: `eBay Item API HTTP ${response.status}`,
        };
      }

      const item = (await response.json()) as {
        itemId?: string;
        title?: string;
        itemWebUrl?: string;
        price?: { value?: string; currency?: string };
        shortDescription?: string;
      };

      const price = item.price?.value ? Number.parseFloat(item.price.value) : null;
      const now = new Date().toISOString();

      return {
        ok: true,
        providerId: this.id,
        data: {
          offers: price
            ? [
                {
                  id: `ebay-${item.itemId || identifiers.ebayItemId}`,
                  retailerName: "eBay Global",
                  retailerSlug: "ebay-global",
                  productTitle: item.title || "eBay Item",
                  listingIdentifier: item.itemId || identifiers.ebayItemId,
                  productUrl: item.itemWebUrl || "https://www.ebay.com",
                  currentPrice: price,
                  originalPrice: null,
                  currency: item.price?.currency || "USD",
                  shippingCost: null,
                  estimatedTotal: null,
                  discountPercent: null,
                  rating: null,
                  reviewCount: null,
                  availability: "in_stock",
                  lastFetchedAt: now,
                  sourceProvider: this.id,
                  priceStatus: "verified_live",
                  matchConfidence: 1,
                  isDemo: false,
                },
              ]
            : [],
          description: item.shortDescription,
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
}
