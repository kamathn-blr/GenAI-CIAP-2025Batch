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

interface FlipkartProductInfo {
  productBaseInfoV1?: {
    productId?: string;
    title?: string;
    productDescription?: string;
    imageUrls?: Record<string, string>;
    maximumRetailPrice?: { amount?: number; currency?: string };
    flipkartSellingPrice?: { amount?: number; currency?: string };
    flipkartSpecialPrice?: { amount?: number; currency?: string };
    productUrl?: string;
    productBrand?: string;
    inStock?: boolean;
    discountPercentage?: number;
    categoryPath?: string;
    attributes?: {
      color?: string;
      storage?: string;
      size?: string;
    };
  };
  categorySpecificInfoV1?: {
    keySpecs?: string[];
    specificationList?: {
      key?: string;
      values?: { key?: string; value?: string[] }[];
    }[];
  };
}

export class FlipkartAffiliateProvider implements ProductProvider {
  readonly id = "flipkart_affiliate" as const;
  readonly name = "Flipkart Affiliate API";
  readonly marketplace = "flipkart.com (INR)";

  private getHeaders(): Record<string, string> | null {
    const id = process.env.FLIPKART_AFFILIATE_ID;
    const token = process.env.FLIPKART_AFFILIATE_TOKEN;
    if (!id || !token) return null;
    return {
      "Fk-Affiliate-Id": id,
      "Fk-Affiliate-Token": token,
      Accept: "application/json",
    };
  }

  isConfigured(): boolean {
    return this.getHeaders() !== null;
  }

  private mapFlipkartProduct(raw: FlipkartProductInfo): NormalizedProduct | null {
    const base = raw.productBaseInfoV1;
    if (!base?.title || !base.productId) return null;

    const title = base.title.trim();
    const brand = extractBrand(title, base.productBrand);
    const model = extractModelToken(title, brand);
    const category = inferCategoryFromText(`${title} ${base.categoryPath ?? ""}`);

    const specs: Record<string, string> = {};
    for (const group of raw.categorySpecificInfoV1?.specificationList ?? []) {
      for (const entry of group.values ?? []) {
        if (entry.key && entry.value?.length) {
          specs[entry.key] = entry.value.join(", ");
        }
      }
    }

    const variantAttributes = extractVariantAttributes(title, specs);
    if (base.attributes?.storage && !variantAttributes.storage) {
      variantAttributes.storage = base.attributes.storage
        .toLowerCase()
        .replace(/\s+/g, "");
    }
    const variantSignature = buildVariantSignature(variantAttributes);

    const currentPrice =
      base.flipkartSpecialPrice?.amount ??
      base.flipkartSellingPrice?.amount ??
      null;
    const originalPrice = base.maximumRetailPrice?.amount ?? null;
    const discountPercent =
      typeof base.discountPercentage === "number"
        ? base.discountPercentage
        : currentPrice !== null &&
            originalPrice !== null &&
            originalPrice > currentPrice
          ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
          : null;

    const imageMap = base.imageUrls ?? {};
    const imageUrl =
      imageMap["800x800"] ||
      imageMap["400x400"] ||
      Object.values(imageMap)[0] ||
      "";

    const now = new Date().toISOString();
    const productUrl =
      base.productUrl || `https://www.flipkart.com/product/p/itme?pid=${base.productId}`;

    const offer: RetailerOffer = {
      id: `flipkart-${base.productId}`,
      retailerName: "Flipkart",
      retailerSlug: "flipkart",
      retailerDomain: "flipkart.com",
      productTitle: title,
      listingIdentifier: base.productId,
      productUrl,
      affiliateUrl: productUrl,
      currentPrice,
      originalPrice,
      currency: base.flipkartSellingPrice?.currency || "INR",
      shippingCost: null, // Flipkart search API does not expose pin-code shipping cost reliably
      estimatedTotal: null,
      discountPercent,
      rating: null,
      reviewCount: null,
      availability: base.inStock === true ? "in_stock" : base.inStock === false ? "out_of_stock" : "unknown",
      lastFetchedAt: now,
      sourceProvider: this.id,
      priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
      matchConfidence: 1,
      isDemo: false,
    };

    return {
      id: `fk-${base.productId}`,
      slug: slugify(`${title}-${base.productId}`),
      name: title,
      brand,
      model,
      category,
      categoryName: category.charAt(0).toUpperCase() + category.slice(1),
      description: base.productDescription || title,
      imageUrl,
      galleryUrls: Object.values(imageMap).filter(Boolean),
      identifiers: { fsn: base.productId },
      variantAttributes,
      variantSignature,
      specifications: specs,
      highlights: raw.categorySpecificInfoV1?.keySpecs ?? [],
      rating: null,
      reviewCount: 0,
      offers: [offer],
      bestPrice: currentPrice,
      bestOriginalPrice: originalPrice,
      bestDiscountPercent: discountPercent,
      lowestPriceRetailer: "Flipkart",
      sellerCount: 1,
      currency: "INR",
      priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
      isDemo: false,
      lastUpdatedAt: now,
      sourceProviders: [this.id],
    };
  }

  async searchProducts(
    query: string,
    options: ProviderSearchOptions = {}
  ): Promise<ProviderCallResult<NormalizedProduct[]>> {
    const headers = this.getHeaders();
    if (!headers) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "FLIPKART_AFFILIATE_ID or FLIPKART_AFFILIATE_TOKEN missing.",
      };
    }

    const rl = checkRateLimit("provider:flipkart", 30, 60_000);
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

    const params = new URLSearchParams({
      query,
      resultCount: String(Math.min(options.limit ?? 10, 10)),
    });
    const url = `https://affiliate-api.flipkart.net/affiliate/search/json?${params.toString()}`;
    const started = Date.now();

    try {
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        url,
        { method: "GET", headers },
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
          error: `Flipkart Affiliate API HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        products?: FlipkartProductInfo[];
      };

      const products = (json.products ?? [])
        .map((p) => this.mapFlipkartProduct(p))
        .filter((p): p is NormalizedProduct => p !== null);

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
    const headers = this.getHeaders();
    if (!headers) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "unconfigured",
        durationMs: 0,
        error: "Flipkart Affiliate credentials missing.",
      };
    }

    if (!identifiers.fsn) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "error",
        durationMs: 0,
        error: "Flipkart FSN/PID required for product lookup.",
      };
    }

    const url = `https://affiliate-api.flipkart.net/affiliate/1.0/product.json?id=${encodeURIComponent(
      identifiers.fsn
    )}`;
    const started = Date.now();

    try {
      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        url,
        { method: "GET", headers },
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
          error: `Flipkart product lookup HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as FlipkartProductInfo;
      const product = this.mapFlipkartProduct(json);

      return {
        ok: true,
        providerId: this.id,
        data: {
          offers: product?.offers ?? [],
          specifications: product?.specifications,
          description: product?.description,
          galleryUrls: product?.galleryUrls,
          identifiers: product?.identifiers,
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
