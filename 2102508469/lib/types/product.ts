export type ProviderId =
  | "serpapi"
  | "amazon_creators"
  | "flipkart_affiliate"
  | "keepa"
  | "ebay_browse"
  | "demo";

export type PriceStatus =
  | "verified_live"
  | "cached"
  | "stale"
  | "unavailable"
  | "demo";

export type AvailabilityStatus =
  | "in_stock"
  | "limited"
  | "out_of_stock"
  | "preorder"
  | "unknown";

export type CategorySlug =
  | "smartphones"
  | "laptops"
  | "headphones"
  | "tablets"
  | "smartwatches"
  | "monitors"
  | "cameras"
  | "appliances"
  | "general";

export interface ProductIdentifiers {
  gtin?: string;
  ean?: string;
  upc?: string;
  mpn?: string;
  asin?: string;
  fsn?: string;
  googleProductId?: string;
  immersivePageToken?: string;
  ebayItemId?: string;
}

export interface VariantAttributes {
  ram?: string;
  storage?: string;
  color?: string;
  screenSize?: string;
  edition?: string;
  connectivity?: string;
  gpu?: string;
  generation?: string;
}

export interface RetailerOffer {
  id: string;
  retailerName: string;
  retailerSlug: string;
  retailerDomain?: string;
  productTitle: string;
  listingIdentifier: string;
  productUrl: string;
  affiliateUrl?: string;
  currentPrice: number | null;
  originalPrice: number | null;
  currency: string;
  shippingCost: number | null; // null means unknown — never assume 0
  additionalCharges?: number | null;
  estimatedTotal: number | null; // null when price or shipping is unknown (if shipping is explicitly 0, equals currentPrice)
  discountPercent: number | null;
  rating: number | null;
  reviewCount: number | null;
  availability: AvailabilityStatus;
  deliveryEstimate?: string;
  lastFetchedAt: string;
  sourceProvider: ProviderId;
  priceStatus: PriceStatus;
  freshnessLabel?: string;
  matchConfidence: number;
  uncertainMatch?: boolean;
  suspiciousOutlier?: boolean;
  validationErrors?: string[];
  isDemo: boolean;
}

export interface PriceHistoryPoint {
  recordedAt: string;
  price: number;
  originalPrice?: number | null;
  retailerName: string;
  providerId: ProviderId;
  sourceType: "keepa_historical" | "verified_snapshot" | "demo_sample";
  isDemo: boolean;
}

export interface PriceHistoryStats {
  currentPrice: number | null;
  lowestPrice: number | null;
  highestPrice: number | null;
  averagePrice: number | null;
  trend: "rising" | "falling" | "stable" | "insufficient_data";
  recentDropPercent: number | null;
  sourceLabel: string;
  isDemo: boolean;
}

export interface NormalizedProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  model: string;
  category: CategorySlug;
  categoryName: string;
  description: string;
  imageUrl: string;
  galleryUrls: string[];
  identifiers: ProductIdentifiers;
  variantAttributes: VariantAttributes;
  variantSignature: string;
  specifications: Record<string, string>;
  highlights: string[];
  warranty?: string;
  rating: number | null;
  reviewCount: number;
  offers: RetailerOffer[];
  bestPrice: number | null;
  bestOriginalPrice: number | null;
  bestDiscountPercent: number | null;
  lowestPriceRetailer: string | null;
  sellerCount: number;
  currency: string;
  priceStatus: PriceStatus;
  isDemo: boolean;
  lastUpdatedAt: string;
  sourceProviders: ProviderId[];
  uncertainMatch?: boolean;
}

export interface SearchFilters {
  query: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  minDiscount?: number;
  retailer?: string;
  availability?: AvailabilityStatus | "all";
  sort?: "relevance" | "price_asc" | "price_desc" | "rating" | "discount" | "popularity" | "newest";
  page?: number;
  limit?: number;
  includeDemo?: boolean;
}

export interface SearchResponse {
  products: NormalizedProduct[];
  total: number;
  page: number;
  limit: number;
  facets: {
    brands: string[];
    categories: { slug: string; name: string }[];
    retailers: string[];
    priceRange: { min: number; max: number };
  };
  dataMode: "live" | "mixed" | "demo" | "unconfigured";
  activeProviders: ProviderId[];
  unconfiguredProviders: { id: ProviderId; name: string; reason: string }[];
  warnings: string[];
}

export interface SpecComparisonRow {
  key: string;
  label: string;
  values: (string | null)[];
  winnerIndex: number | null;
  hasDifference: boolean;
  unit?: string;
}

export interface ProductComparisonResult {
  category: CategorySlug;
  categoryLabel: string;
  products: NormalizedProduct[];
  rows: SpecComparisonRow[];
  bestPriceIndex: number | null;
  bestRatingIndex: number | null;
  bestSpecsIndex: number | null;
  bestValueIndex: number | null;
  insights: {
    productId: string;
    advantages: string[];
    disadvantages: string[];
  }[];
  warnings: string[];
}
