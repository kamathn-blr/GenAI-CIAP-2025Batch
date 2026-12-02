import { classifyPriceFreshness } from "@/lib/config/freshness";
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
  isAccessoryTitle,
  isRefurbishedTitle,
} from "@/lib/providers/product-matcher";
import { computeVerifiedDiscount } from "@/lib/providers/price-validator";
import {
  checkRateLimit,
  fetchWithTimeoutAndRetry,
} from "@/lib/providers/rate-limiter";
import type {
  AvailabilityStatus,
  NormalizedProduct,
  ProductIdentifiers,
  RetailerOffer,
} from "@/lib/types/product";
import {
  parseINRNumber,
  sanitizeError,
  slugify,
} from "@/lib/utils";

interface SerpShoppingItem {
  position?: number;
  title?: string;
  product_id?: string;
  product_link?: string;
  link?: string;
  source?: string;
  price?: string;
  extracted_price?: number;
  old_price?: string;
  extracted_old_price?: number;
  original_price?: string;
  extracted_original_price?: number;
  rating?: number;
  reviews?: number;
  thumbnail?: string;
  serpapi_thumbnail?: string;
  delivery?: string;
  shipping?: string;
  extensions?: string[];
  snippet?: string;
  immersive_product_page_token?: string;
}

interface SerpImmersiveStore {
  name?: string;
  title?: string;
  link?: string;
  price?: string;
  extracted_price?: number;
  original_price?: string;
  extracted_original_price?: number;
  shipping?: string;
  shipping_extracted?: number;
  total?: string;
  extracted_total?: number;
  rating?: number;
  reviews?: number;
  details_and_offers?: string[];
  availability?: string;
}

function parseShippingFromText(text?: string): {
  shippingCost: number | null;
  deliveryEstimate?: string;
} {
  if (!text) return { shippingCost: null };
  const lower = text.toLowerCase();
  if (lower.includes("free delivery") || lower.includes("free shipping") || lower === "free") {
    return { shippingCost: 0, deliveryEstimate: text };
  }
  const rupeeMatch = text.match(/₹\s*([\d,]+(?:\.\d{1,2})?)/);
  if (rupeeMatch) {
    return {
      shippingCost: parseINRNumber(rupeeMatch[1]),
      deliveryEstimate: text,
    };
  }
  return { shippingCost: null, deliveryEstimate: text };
}

function parseAvailability(text?: string): AvailabilityStatus {
  if (!text) return "unknown";
  const lower = text.toLowerCase();
  if (lower.includes("out of stock") || lower.includes("unavailable")) {
    return "out_of_stock";
  }
  if (lower.includes("pre-order") || lower.includes("preorder")) {
    return "preorder";
  }
  if (lower.includes("only") && lower.includes("left")) {
    return "limited";
  }
  if (lower.includes("in stock") || lower.includes("available")) {
    return "in_stock";
  }
  return "unknown";
}

export class SerpApiProvider implements ProductProvider {
  readonly id = "serpapi" as const;
  readonly name = "SerpApi Google Shopping & Product";
  readonly marketplace = "India (gl=in)";

  private getApiKey(): string | undefined {
    return process.env.SERPAPI_API_KEY;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async searchProducts(
    query: string,
    options: ProviderSearchOptions = {}
  ): Promise<ProviderCallResult<NormalizedProduct[]>> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: [],
        status: "unconfigured",
        durationMs: 0,
        error: "SERPAPI_API_KEY is not configured.",
      };
    }

    const rl = checkRateLimit("provider:serpapi", 30, 60_000);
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
      engine: "google_shopping",
      google_domain: "google.co.in",
      location: "Mumbai,Maharashtra,India",
      q: query,
      gl: "in",
      hl: "en",
      api_key: apiKey,
    });
    if (options.minPrice) params.set("tbs", `mr:1,price:1,ppr_min:${options.minPrice}${options.maxPrice ? `,ppr_max:${options.maxPrice}` : ""}`);
    else if (options.maxPrice) params.set("tbs", `mr:1,price:1,ppr_max:${options.maxPrice}`);

    const url = `https://serpapi.com/search.json?${params.toString()}`;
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
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `SerpApi HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        error?: string;
        shopping_results?: SerpShoppingItem[];
      };

      if (json.error) {
        return {
          ok: false,
          providerId: this.id,
          data: [],
          status: "error",
          httpStatus: response.status,
          durationMs,
          error: sanitizeError(json.error),
        };
      }

      const limit = options.limit ?? 20;
      const queryRequestsAccessory = isAccessoryTitle(query);
      const queryRequestsRefurbished = isRefurbishedTitle(query);
      const items = (json.shopping_results ?? [])
        .filter((item) => {
          if (!item.title) return false;
          if (!queryRequestsAccessory && isAccessoryTitle(item.title)) {
            return false;
          }
          if (!queryRequestsRefurbished && isRefurbishedTitle(item.title)) {
            return false;
          }
          return true;
        })
        .slice(0, limit);
      const now = new Date().toISOString();

      const products: NormalizedProduct[] = items
        .filter((item) => Boolean(item.title))
        .map((item, idx) => {
          const title = item.title!.trim();
          const brand = extractBrand(title);
          const model = extractModelToken(title, brand);
          const category = inferCategoryFromText(title);
          const variantAttributes = extractVariantAttributes(title);
          const variantSignature = buildVariantSignature(variantAttributes);

          const currentPrice =
            typeof item.extracted_price === "number"
              ? item.extracted_price
              : parseINRNumber(item.price);
          const originalPrice =
            typeof item.extracted_original_price === "number"
              ? item.extracted_original_price
              : typeof item.extracted_old_price === "number"
                ? item.extracted_old_price
                : parseINRNumber(item.original_price ?? item.old_price);

          const { shippingCost, deliveryEstimate } = parseShippingFromText(
            item.delivery ?? item.shipping
          );

          const estimatedTotal =
            currentPrice !== null && shippingCost !== null
              ? currentPrice + shippingCost
              : null;

          const discountPercent = computeVerifiedDiscount(
            currentPrice,
            originalPrice,
            true
          );

          const freshness = classifyPriceFreshness({
            lastFetchedAt: now,
            isDemo: false,
            currentPrice,
            fromCache: false,
          });

          const retailerName = item.source?.trim() || "Google Shopping Merchant";
          const retailerSlug = slugify(retailerName) || "merchant";
          const listingId =
            item.product_id || `${retailerSlug}-${idx}-${slugify(title).slice(0, 24)}`;
          const productId = item.product_id
            ? `serpapi-${item.product_id}`
            : `serpapi-${slugify(title).slice(0, 48)}-${idx}`;

          const offer: RetailerOffer = {
            id: `${productId}-${retailerSlug}`,
            retailerName,
            retailerSlug,
            productTitle: title,
            listingIdentifier: listingId,
            productUrl: item.product_link || item.link || "https://shopping.google.co.in",
            currentPrice,
            originalPrice,
            currency: "INR",
            shippingCost,
            estimatedTotal,
            discountPercent,
            rating: typeof item.rating === "number" ? item.rating : null,
            reviewCount: typeof item.reviews === "number" ? item.reviews : null,
            availability: currentPrice !== null ? "in_stock" : "unknown",
            deliveryEstimate,
            lastFetchedAt: now,
            sourceProvider: this.id,
            priceStatus: freshness.status,
            freshnessLabel: freshness.label,
            matchConfidence: 1,
            isDemo: false,
          };

          return {
            id: productId,
            slug: slugify(`${title}-${variantSignature}`),
            name: title,
            brand,
            model,
            category,
            categoryName: category.charAt(0).toUpperCase() + category.slice(1),
            description:
              item.snippet ||
              (item.extensions?.length
                ? item.extensions.join(" · ")
                : `${title} listed on ${retailerName}`),
            imageUrl: item.thumbnail || item.serpapi_thumbnail || "",
            galleryUrls:
              item.thumbnail || item.serpapi_thumbnail
                ? [item.thumbnail || item.serpapi_thumbnail!]
                : [],
            identifiers: {
              googleProductId: item.product_id,
              immersivePageToken: item.immersive_product_page_token,
            },
            variantAttributes,
            variantSignature,
            specifications: {},
            highlights: item.extensions ?? [],
            rating: typeof item.rating === "number" ? item.rating : null,
            reviewCount: typeof item.reviews === "number" ? item.reviews : 0,
            offers: [offer],
            bestPrice: currentPrice,
            bestOriginalPrice: originalPrice,
            bestDiscountPercent: discountPercent,
            lowestPriceRetailer: retailerName,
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
        status: "timeout",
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
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "unconfigured",
        durationMs: 0,
        error: "SERPAPI_API_KEY is not configured.",
      };
    }

    if (!identifiers.immersivePageToken && !identifiers.googleProductId) {
      return {
        ok: false,
        providerId: this.id,
        data: { offers: [] },
        status: "error",
        durationMs: 0,
        error: "Missing Google product_id or immersive_product_page_token.",
      };
    }

    const params = new URLSearchParams({
      api_key: apiKey,
      google_domain: "google.co.in",
      gl: "in",
      hl: "en",
    });

    if (identifiers.immersivePageToken) {
      params.set("engine", "google_immersive_product");
      params.set("page_token", identifiers.immersivePageToken);
    } else if (identifiers.googleProductId) {
      params.set("engine", "google_product");
      params.set("product_id", identifiers.googleProductId);
      params.set("offers", "1");
    }

    const url = `https://serpapi.com/search.json?${params.toString()}`;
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
          error: `SerpApi HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        product_results?: {
          title?: string;
          brand?: string;
          description?: string;
          thumbnails?: string[];
          stores?: SerpImmersiveStore[];
          about_the_product?: {
            title?: string;
            description?: string;
            features?: { title?: string; value?: string }[];
          };
          specs?: Record<string, string>;
        };
        sellers_results?: {
          online_sellers?: {
            name?: string;
            link?: string;
            base_price?: string;
            total_price?: string;
            additional_price?: { shipping?: string };
            details_and_offers?: string[];
          }[];
        };
      };

      const now = new Date().toISOString();
      const offers: RetailerOffer[] = [];
      const title = json.product_results?.title || "Product";

      for (const [idx, store] of (json.product_results?.stores ?? []).entries()) {
        const currentPrice =
          typeof store.extracted_price === "number"
            ? store.extracted_price
            : parseINRNumber(store.price);
        const originalPrice =
          typeof store.extracted_original_price === "number"
            ? store.extracted_original_price
            : parseINRNumber(store.original_price);
        const parsedShip = parseShippingFromText(
          store.shipping ?? store.details_and_offers?.join(" ")
        );
        const shippingCost =
          typeof store.shipping_extracted === "number"
            ? store.shipping_extracted
            : parsedShip.shippingCost;
        // Strict rule: never confirm estimatedTotal when shippingCost is unknown
        const estimatedTotal =
          currentPrice !== null && shippingCost !== null
            ? currentPrice + shippingCost
            : null;

        const discountPercent =
          currentPrice !== null &&
          originalPrice !== null &&
          originalPrice > currentPrice
            ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
            : null;

        const retailerName = store.name?.trim() || `Store ${idx + 1}`;
        const freshness = classifyPriceFreshness({
          lastFetchedAt: now,
          isDemo: false,
          currentPrice,
          fromCache: false,
        });
        offers.push({
          id: `serpapi-store-${slugify(retailerName)}-${idx}`,
          retailerName,
          retailerSlug: slugify(retailerName),
          productTitle: store.title?.trim() || title,
          listingIdentifier: `${identifiers.googleProductId || "immersive"}-${slugify(retailerName)}-${idx}`,
          productUrl: store.link || "https://shopping.google.co.in",
          currentPrice,
          originalPrice,
          currency: "INR",
          shippingCost,
          estimatedTotal,
          discountPercent,
          rating: typeof store.rating === "number" ? store.rating : null,
          reviewCount: typeof store.reviews === "number" ? store.reviews : null,
          availability: parseAvailability(
            store.availability ?? store.details_and_offers?.join(" ")
          ),
          deliveryEstimate: parsedShip.deliveryEstimate,
          lastFetchedAt: now,
          sourceProvider: this.id,
          priceStatus: freshness.status,
          freshnessLabel: freshness.label,
          matchConfidence: 0.96,
          isDemo: false,
        });
      }

      for (const [idx, seller] of (
        json.sellers_results?.online_sellers ?? []
      ).entries()) {
        const currentPrice = parseINRNumber(seller.base_price);
        const parsedShip = parseShippingFromText(
          seller.additional_price?.shipping
        );
        const totalParsed = parseINRNumber(seller.total_price);
        const estimatedTotal =
          totalParsed ??
          (currentPrice !== null && parsedShip.shippingCost !== null
            ? currentPrice + parsedShip.shippingCost
            : null);

        const retailerName = seller.name?.trim() || `Seller ${idx + 1}`;
        offers.push({
          id: `serpapi-seller-${slugify(retailerName)}-${idx}`,
          retailerName,
          retailerSlug: slugify(retailerName),
          productTitle: title,
          listingIdentifier: `${identifiers.googleProductId || "product"}-${slugify(retailerName)}-${idx}`,
          productUrl: seller.link || "https://shopping.google.co.in",
          currentPrice,
          originalPrice: null,
          currency: "INR",
          shippingCost: parsedShip.shippingCost,
          estimatedTotal,
          discountPercent: null,
          rating: null,
          reviewCount: null,
          availability: currentPrice !== null ? "in_stock" : "unknown",
          deliveryEstimate: parsedShip.deliveryEstimate,
          lastFetchedAt: now,
          sourceProvider: this.id,
          priceStatus: currentPrice !== null ? "verified_live" : "unavailable",
          matchConfidence: 0.96,
          isDemo: false,
        });
      }

      const specs: Record<string, string> = {
        ...(json.product_results?.specs ?? {}),
      };
      for (const feat of json.product_results?.about_the_product?.features ?? []) {
        if (feat.title && feat.value) {
          specs[feat.title] = feat.value;
        }
      }

      return {
        ok: true,
        providerId: this.id,
        data: {
          offers,
          specifications: specs,
          description:
            json.product_results?.about_the_product?.description ||
            json.product_results?.description,
          galleryUrls: json.product_results?.thumbnails,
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
        status: "timeout",
        durationMs: Date.now() - started,
        error: sanitizeError(err),
      };
    }
  }

  /**
   * Resolves a full NormalizedProduct directly by SerpApi Google Product catalog ID
   * when opening a deep link (/products/serpapi-<id>) cold.
   */
  async getProductByCatalogId(
    productId: string
  ): Promise<ProviderCallResult<NormalizedProduct | null>> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        data: null,
        status: "unconfigured",
        durationMs: 0,
        error: "SERPAPI_API_KEY is not configured.",
      };
    }

    const params = new URLSearchParams({
      engine: "google_product",
      product_id: productId,
      google_domain: "google.co.in",
      gl: "in",
      hl: "en",
      offers: "1",
      api_key: apiKey,
    });

    const url = `https://serpapi.com/search.json?${params.toString()}`;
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
          data: null,
          status: response.status === 429 ? "rate_limited" : "error",
          httpStatus: response.status,
          durationMs,
          error: `SerpApi HTTP ${response.status}`,
        };
      }

      const json = (await response.json()) as {
        error?: string;
        product_results?: {
          title?: string;
          description?: string;
          rating?: number;
          reviews?: number;
          media?: { link?: string }[];
          thumbnails?: string[];
          specs?: Record<string, string>;
        };
        sellers_results?: {
          online_sellers?: {
            name?: string;
            link?: string;
            base_price?: string;
            total_price?: string;
            additional_price?: { shipping?: string };
          }[];
        };
      };

      if (json.error || !json.product_results?.title) {
        return {
          ok: false,
          providerId: this.id,
          data: null,
          status: "error",
          httpStatus: response.status,
          durationMs,
          error: json.error
            ? sanitizeError(json.error)
            : "Product not returned by SerpApi google_product",
        };
      }

      const title = json.product_results.title.trim();
      const brand = extractBrand(title);
      const model = extractModelToken(title, brand);
      const category = inferCategoryFromText(title);
      const variantAttributes = extractVariantAttributes(title);
      const variantSignature = buildVariantSignature(variantAttributes);
      const now = new Date().toISOString();

      const offers: RetailerOffer[] = (
        json.sellers_results?.online_sellers ?? []
      ).map((seller, idx) => {
        const currentPrice = parseINRNumber(seller.base_price);
        const parsedShip = parseShippingFromText(
          seller.additional_price?.shipping
        );
        const estimatedTotal =
          currentPrice !== null && parsedShip.shippingCost !== null
            ? currentPrice + parsedShip.shippingCost
            : null;
        const retailerName = seller.name?.trim() || `Seller ${idx + 1}`;
        const freshness = classifyPriceFreshness({
          lastFetchedAt: now,
          isDemo: false,
          currentPrice,
          fromCache: false,
        });

        return {
          id: `serpapi-${productId}-${slugify(retailerName)}-${idx}`,
          retailerName,
          retailerSlug: slugify(retailerName),
          productTitle: title,
          listingIdentifier: `${productId}-${idx}`,
          productUrl: seller.link || "https://shopping.google.co.in",
          currentPrice,
          originalPrice: null,
          currency: "INR",
          shippingCost: parsedShip.shippingCost,
          estimatedTotal,
          discountPercent: null,
          rating: null,
          reviewCount: null,
          availability: currentPrice !== null ? "in_stock" : "unknown",
          deliveryEstimate: parsedShip.deliveryEstimate,
          lastFetchedAt: now,
          sourceProvider: this.id,
          priceStatus: freshness.status,
          freshnessLabel: freshness.label,
          matchConfidence: 0.96,
          isDemo: false,
        };
      });

      const galleryUrls = [
        ...(json.product_results.thumbnails ?? []),
        ...(json.product_results.media?.map((m) => m.link || "").filter(Boolean) ?? []),
      ];

      const bestOffer = offers.find((o) => o.currentPrice !== null);

      const product: NormalizedProduct = {
        id: `serpapi-${productId}`,
        slug: slugify(`${title}-${variantSignature}`),
        name: title,
        brand,
        model,
        category,
        categoryName: category.charAt(0).toUpperCase() + category.slice(1),
        description: json.product_results.description || title,
        imageUrl: galleryUrls[0] || "",
        galleryUrls: Array.from(new Set(galleryUrls)),
        identifiers: { googleProductId: productId },
        variantAttributes,
        variantSignature,
        specifications: json.product_results.specs ?? {},
        highlights: [],
        rating:
          typeof json.product_results.rating === "number"
            ? json.product_results.rating
            : null,
        reviewCount:
          typeof json.product_results.reviews === "number"
            ? json.product_results.reviews
            : 0,
        offers,
        bestPrice: bestOffer?.currentPrice ?? null,
        bestOriginalPrice: null,
        bestDiscountPercent: null,
        lowestPriceRetailer: bestOffer?.retailerName ?? null,
        sellerCount: offers.length,
        currency: "INR",
        priceStatus: bestOffer ? "verified_live" : "unavailable",
        isDemo: false,
        lastUpdatedAt: now,
        sourceProviders: [this.id],
      };

      return {
        ok: true,
        providerId: this.id,
        data: product,
        status: "success",
        httpStatus: response.status,
        durationMs,
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        data: null,
        status: "timeout",
        durationMs: Date.now() - started,
        error: sanitizeError(err),
      };
    }
  }
}
