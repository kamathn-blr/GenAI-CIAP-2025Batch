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

/**
 * Official Amazon Creators API v1 Adapter (replaces deprecated PA-API 5.0).
 * Marketplace: www.amazon.in (EU/India region OAuth token endpoint).
 */
interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

interface CreatorsApiItem {
  asin?: string;
  detailPageURL?: string;
  images?: {
    primary?: { large?: { url?: string }; medium?: { url?: string } };
    variants?: { large?: { url?: string } }[];
  };
  itemInfo?: {
    title?: { displayValue?: string };
    byLineInfo?: { brand?: { displayValue?: string } };
    features?: { displayValues?: string[] };
    manufactureInfo?: { model?: { displayValue?: string } };
    externalIds?: {
      eANs?: { displayValues?: string[] };
      uPCs?: { displayValues?: string[] };
    };
  };
  offersV2?: {
    listings?: {
      price?: {
        amount?: number;
        currency?: string;
        savings?: { amount?: number; percentage?: number };
      };
      savingBasis?: { amount?: number; currency?: string };
      availability?: { type?: string; message?: string };
      deliveryInfo?: { isFreeShippingEligible?: boolean };
    }[];
  };
}

let tokenCache: CachedToken | null = null;

export class AmazonCreatorsProvider implements ProductProvider {
  readonly id = "amazon_creators" as const;
  readonly name = "Amazon Creators API v1";
  readonly marketplace = "www.amazon.in";

  private getCredentials() {
    return {
      credentialId: process.env.AMAZON_CREATORS_CREDENTIAL_ID,
      credentialSecret: process.env.AMAZON_CREATORS_CREDENTIAL_SECRET,
      partnerTag: process.env.AMAZON_ASSOCIATES_PARTNER_TAG,
    };
  }

  isConfigured(): boolean {
    const c = this.getCredentials();
    return Boolean(c.credentialId && c.credentialSecret && c.partnerTag);
  }

  private async getAccessToken(): Promise<string> {
    if (tokenCache && Date.now() < tokenCache.expiresAtMs - 60_000) {
      return tokenCache.accessToken;
    }

    const { credentialId, credentialSecret } = this.getCredentials();
    if (!credentialId || !credentialSecret) {
      throw new Error("Amazon Creators API credentials are not configured.");
    }

    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: credentialId,
      client_secret: credentialSecret,
      scope: "creatorsapi::default",
    });

    // India falls under EU/EMEA token endpoint (v3.2)
    const { response } = await fetchWithTimeoutAndRetry(
      "https://api.amazon.co.uk/auth/o2/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      },
      { providerId: this.id, timeoutMs: 8_000, retries: 1 }
    );

    if (!response.ok) {
      throw new Error(`Amazon Creators OAuth failed with HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!json.access_token) {
      throw new Error("Amazon Creators OAuth response missing access_token");
    }

    tokenCache = {
      accessToken: json.access_token,
      expiresAtMs: Date.now() + (json.expires_in ?? 3600) * 1000,
    };

    return tokenCache.accessToken;
  }

  private mapItemToProduct(item: CreatorsApiItem): NormalizedProduct | null {
    const title = item.itemInfo?.title?.displayValue?.trim();
    if (!title || !item.asin) return null;

    const brand = extractBrand(
      title,
      item.itemInfo?.byLineInfo?.brand?.displayValue
    );
    const model =
      item.itemInfo?.manufactureInfo?.model?.displayValue?.trim() ||
      extractModelToken(title, brand);
    const category = inferCategoryFromText(title);
    const variantAttributes = extractVariantAttributes(title);
    const variantSignature = buildVariantSignature(variantAttributes);

    const listing = item.offersV2?.listings?.[0];
    const currentPrice =
      typeof listing?.price?.amount === "number" ? listing.price.amount : null;
    const originalPrice =
      typeof listing?.savingBasis?.amount === "number"
        ? listing.savingBasis.amount
        : currentPrice !== null && typeof listing?.price?.savings?.amount === "number"
          ? currentPrice + listing.price.savings.amount
          : null;
    const discountPercent =
      typeof listing?.price?.savings?.percentage === "number"
        ? listing.price.savings.percentage
        : currentPrice !== null &&
            originalPrice !== null &&
            originalPrice > currentPrice
          ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
          : null;

    const shippingCost =
      listing?.deliveryInfo?.isFreeShippingEligible === true ? 0 : null;
    const estimatedTotal =
      currentPrice !== null && shippingCost !== null
        ? currentPrice + shippingCost
        : null;

    const now = new Date().toISOString();
    const productUrl =
      item.detailPageURL || `https://www.amazon.in/dp/${item.asin}`;
    const imageUrl =
      item.images?.primary?.large?.url ||
      item.images?.primary?.medium?.url ||
      "";
    const galleryUrls = Array.from(
      new Set(
        [
          imageUrl,
          ...(item.images?.variants?.map((v) => v.large?.url || "") ?? []),
        ].filter(Boolean)
      )
    );

    const availMsg = listing?.availability?.message || listing?.availability?.type || "";
    const availability = availMsg.toLowerCase().includes("out of stock")
      ? "out_of_stock"
      : currentPrice !== null
        ? "in_stock"
        : "unknown";

    const offer: RetailerOffer = {
      id: `amazon-${item.asin}`,
      retailerName: "Amazon.in",
      retailerSlug: "amazon-in",
      retailerDomain: "amazon.in",
      productTitle: title,
      listingIdentifier: item.asin,
      productUrl,
      affiliateUrl: productUrl,
      currentPrice,
      originalPrice,
      currency: listing?.price?.currency || "INR",
      shippingCost,
      estimatedTotal,
      discountPercent,
      rating: null,
      reviewCount: null,
      availability,
      deliveryEstimate: listing?.availability?.message,
      lastFetchedAt: now,
      sourceProvider: this.id,
      priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
      matchConfidence: 1,
      isDemo: false,
    };

    const ean = item.itemInfo?.externalIds?.eANs?.displayValues?.[0];
    const upc = item.itemInfo?.externalIds?.uPCs?.displayValues?.[0];

    return {
      id: `amz-${item.asin}`,
      slug: slugify(`${title}-${item.asin}`),
      name: title,
      brand,
      model,
      category,
      categoryName: category.charAt(0).toUpperCase() + category.slice(1),
      description: (item.itemInfo?.features?.displayValues ?? []).join(" "),
      imageUrl,
      galleryUrls,
      identifiers: {
        asin: item.asin,
        ean,
        upc,
      },
      variantAttributes,
      variantSignature,
      specifications: {},
      highlights: item.itemInfo?.features?.displayValues ?? [],
      rating: null,
      reviewCount: 0,
      offers: [offer],
      bestPrice: currentPrice,
      bestOriginalPrice: originalPrice,
      bestDiscountPercent: discountPercent,
      lowestPriceRetailer: "Amazon.in",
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
    if (!this.isConfigured()) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error:
          "AMAZON_CREATORS_CREDENTIAL_ID, AMAZON_CREATORS_CREDENTIAL_SECRET, or AMAZON_ASSOCIATES_PARTNER_TAG missing.",
      };
    }

    const rl = checkRateLimit("provider:amazon_creators", 50, 60_000);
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
      const { partnerTag } = this.getCredentials();

      const payload = {
        keywords: query,
        itemCount: Math.min(options.limit ?? 10, 10),
        marketplace: "www.amazon.in",
        partnerTag,
        languagesOfPreference: ["en_IN"],
        currencyOfPreference: "INR",
        resources: [
          "images.primary.large",
          "images.variants.large",
          "itemInfo.title",
          "itemInfo.byLineInfo",
          "itemInfo.features",
          "itemInfo.manufactureInfo",
          "itemInfo.externalIds",
          "offersV2.listings.price",
          "offersV2.listings.savingBasis",
          "offersV2.listings.availability",
          "offersV2.listings.deliveryInfo",
        ],
      };

      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        "https://creatorsapi.amazon/catalog/v1/searchItems",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "x-marketplace": "www.amazon.in",
          },
          body: JSON.stringify(payload),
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
          error: `Amazon Creators API HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        searchResult?: { items?: CreatorsApiItem[] };
      };

      const products = (json.searchResult?.items ?? [])
        .map((item) => this.mapItemToProduct(item))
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
    if (!this.isConfigured()) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "unconfigured",
        durationMs: 0,
        error: "Amazon Creators API credentials missing.",
      };
    }

    const lookupId = identifiers.asin || identifiers.ean || identifiers.upc;
    if (!lookupId) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "error",
        durationMs: 0,
        error: "ASIN, EAN, or UPC required for Amazon Creators GetItems.",
      };
    }

    const started = Date.now();
    try {
      const token = await this.getAccessToken();
      const { partnerTag } = this.getCredentials();
      const itemIdType = identifiers.asin
        ? "ASIN"
        : identifiers.ean
          ? "EAN"
          : "UPC";

      const { response, durationMs } = await fetchWithTimeoutAndRetry(
        "https://creatorsapi.amazon/catalog/v1/getItems",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "x-marketplace": "www.amazon.in",
          },
          body: JSON.stringify({
            itemIds: [lookupId],
            itemIdType,
            marketplace: "www.amazon.in",
            partnerTag,
            resources: [
              "images.primary.large",
              "itemInfo.title",
              "itemInfo.byLineInfo",
              "itemInfo.features",
              "offersV2.listings.price",
              "offersV2.listings.savingBasis",
              "offersV2.listings.availability",
              "offersV2.listings.deliveryInfo",
            ],
          }),
        },
        { providerId: this.id, timeoutMs: 8_000, retries: 1 }
      );

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          data: { offers: [] },
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `Amazon Creators GetItems HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        itemsResult?: { items?: CreatorsApiItem[] };
      };
      const item = json.itemsResult?.items?.[0];
      const product = item ? this.mapItemToProduct(item) : null;

      return {
        ok: true,
        providerId: this.id,
        data: {
          offers: product?.offers ?? [],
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
