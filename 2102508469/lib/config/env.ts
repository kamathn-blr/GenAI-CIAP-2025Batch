import type { ProviderId } from "@/lib/types/product";

export interface ProviderConfigStatus {
  id: ProviderId;
  name: string;
  marketplace: string;
  configured: boolean;
  missingEnvVars: string[];
  supportsIndia: boolean;
  notes: string;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export function isDemoModeEnabled(): boolean {
  // Strict live-only mode across normal application flows
  return false;
}

export function getProviderConfigStatuses(): ProviderConfigStatus[] {
  return [
    {
      id: "serpapi",
      name: "SerpApi Google Shopping & Product",
      marketplace: "India (gl=in, INR)",
      configured: Boolean(process.env.SERPAPI_API_KEY),
      missingEnvVars: process.env.SERPAPI_API_KEY ? [] : ["SERPAPI_API_KEY"],
      supportsIndia: true,
      notes:
        "Primary multi-retailer Indian aggregator returning Amazon.in, Flipkart, Croma, Reliance Digital, Vijay Sales, and Tata CLiQ offers.",
    },
    {
      id: "amazon_creators",
      name: "Amazon Creators API v1",
      marketplace: "www.amazon.in (INR)",
      configured: Boolean(
        process.env.AMAZON_CREATORS_CREDENTIAL_ID &&
          process.env.AMAZON_CREATORS_CREDENTIAL_SECRET &&
          process.env.AMAZON_ASSOCIATES_PARTNER_TAG
      ),
      missingEnvVars: [
        ...(process.env.AMAZON_CREATORS_CREDENTIAL_ID
          ? []
          : ["AMAZON_CREATORS_CREDENTIAL_ID"]),
        ...(process.env.AMAZON_CREATORS_CREDENTIAL_SECRET
          ? []
          : ["AMAZON_CREATORS_CREDENTIAL_SECRET"]),
        ...(process.env.AMAZON_ASSOCIATES_PARTNER_TAG
          ? []
          : ["AMAZON_ASSOCIATES_PARTNER_TAG"]),
      ],
      supportsIndia: true,
      notes:
        "Official replacement for PA-API 5.0 using OAuth 2.0 (EU/IN endpoint). Requires active Amazon Associates India account with qualifying sales.",
    },
    {
      id: "flipkart_affiliate",
      name: "Flipkart Affiliate API",
      marketplace: "flipkart.com (INR)",
      configured: Boolean(
        process.env.FLIPKART_AFFILIATE_ID && process.env.FLIPKART_AFFILIATE_TOKEN
      ),
      missingEnvVars: [
        ...(process.env.FLIPKART_AFFILIATE_ID ? [] : ["FLIPKART_AFFILIATE_ID"]),
        ...(process.env.FLIPKART_AFFILIATE_TOKEN
          ? []
          : ["FLIPKART_AFFILIATE_TOKEN"]),
      ],
      supportsIndia: true,
      notes:
        "Official Flipkart keyword search, FSN lookup, and Deals of the Day feeds. Direct new sign-ups are currently restricted.",
    },
    {
      id: "keepa",
      name: "Keepa API",
      marketplace: "amazon.in (domain=10, INR)",
      configured: Boolean(process.env.KEEPA_API_KEY),
      missingEnvVars: process.env.KEEPA_API_KEY ? [] : ["KEEPA_API_KEY"],
      supportsIndia: true,
      notes:
        "Provides verified Amazon India historical price time-series and lowest-price analytics. Paid subscription required (no free tier).",
    },
    {
      id: "ebay_browse",
      name: "eBay Browse API",
      marketplace: "International (EBAY_US / EBAY_GB)",
      configured: Boolean(
        process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET
      ),
      missingEnvVars: [
        ...(process.env.EBAY_CLIENT_ID ? [] : ["EBAY_CLIENT_ID"]),
        ...(process.env.EBAY_CLIENT_SECRET ? [] : ["EBAY_CLIENT_SECRET"]),
      ],
      supportsIndia: false,
      notes:
        "eBay India (EBAY_IN) is retired in modern REST APIs; adapter supports international cross-border reference only.",
    },
  ];
}

export function getConfiguredLiveProviders(): ProviderId[] {
  return getProviderConfigStatuses()
    .filter((p) => p.configured)
    .map((p) => p.id);
}
