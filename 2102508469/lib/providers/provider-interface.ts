import type {
  NormalizedProduct,
  PriceHistoryPoint,
  ProductIdentifiers,
  ProviderId,
  RetailerOffer,
} from "@/lib/types/product";

export interface ProviderSearchOptions {
  limit?: number;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface ProviderCallResult<T> {
  ok: boolean;
  providerId: ProviderId;
  data: T;
  status: "success" | "error" | "rate_limited" | "timeout" | "unconfigured";
  httpStatus?: number;
  durationMs: number;
  error?: string;
}

export interface ProductProvider {
  readonly id: ProviderId;
  readonly name: string;
  readonly marketplace: string;
  isConfigured(): boolean;
  searchProducts(
    query: string,
    options?: ProviderSearchOptions
  ): Promise<ProviderCallResult<NormalizedProduct[]>>;
  getProductOffers(
    identifiers: ProductIdentifiers,
    fallbackQuery?: string
  ): Promise<
    ProviderCallResult<{
      offers: RetailerOffer[];
      specifications?: Record<string, string>;
      description?: string;
      galleryUrls?: string[];
      identifiers?: ProductIdentifiers;
    }>
  >;
  getPriceHistory?(
    identifiers: ProductIdentifiers
  ): Promise<ProviderCallResult<PriceHistoryPoint[]>>;
  getDeals?(category?: string): Promise<ProviderCallResult<NormalizedProduct[]>>;
}
