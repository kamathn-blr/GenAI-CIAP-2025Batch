import { getProviderConfigStatuses } from "@/lib/config/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ProviderId } from "@/lib/types/product";
import { sanitizeError } from "@/lib/utils";

export type PricingTier = "free" | "freemium" | "paid";

export type AuthStatus =
  | "Authenticated"
  | "Credentials Missing"
  | "Authorization Required"
  | "Auth Error"
  | "Disabled"
  | "Configured (Unverified)";

export type ConnectionStatus =
  | "CONNECTED"
  | "MISSING CREDENTIALS"
  | "AUTHORIZATION REQUIRED"
  | "RATE LIMITED"
  | "TEMPORARILY UNAVAILABLE"
  | "INVALID RESPONSE"
  | "ERROR"
  | "DISABLED";

export interface ProviderRuntimeTelemetry {
  id: ProviderId;
  enabled: boolean;
  priority: number;
  isPrimary: boolean;
  pricingTier: PricingTier;
  pricingLabel: string;
  apiUsage: number;
  remainingQuota: number | null;
  monthlyQuota: number | null;
  quotaLabel: string;
  lastSuccessAt: string | null;
  lastFailedAt: string | null;
  lastDurationMs: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  authStatus: AuthStatus;
  connectionStatus: ConnectionStatus;
}

export interface FullProviderIntegrationStatus extends ProviderRuntimeTelemetry {
  name: string;
  marketplace: string;
  configured: boolean;
  missingEnvVars: string[];
  supportsIndia: boolean;
  notes: string;
}

export interface ServiceIntegrationStatus {
  id: "supabase" | "gemini" | "resend";
  name: string;
  category: string;
  pricingLabel: string;
  configured: boolean;
  enabled: boolean;
  connectionStatus: ConnectionStatus;
  authStatus: AuthStatus;
  missingEnvVars: string[];
  apiUsage: number | null;
  remainingQuota: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

interface InternalTelemetry {
  enabled: boolean;
  priority: number;
  pricingTier: PricingTier;
  pricingLabel: string;
  monthlyQuota: number | null;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  lastSuccessAt: string | null;
  lastFailedAt: string | null;
  lastDurationMs: number | null;
  lastStatus?: string;
  lastHttpStatus?: number;
  lastError: string | null;
  lastErrorAt: string | null;
}

const DEFAULT_META: Record<
  Exclude<ProviderId, "demo">,
  Omit<
    InternalTelemetry,
    | "totalRequests"
    | "successfulRequests"
    | "failedRequests"
    | "lastSuccessAt"
    | "lastFailedAt"
    | "lastDurationMs"
    | "lastError"
    | "lastErrorAt"
  >
> = {
  serpapi: {
    enabled: true,
    priority: 1,
    pricingTier: "freemium",
    pricingLabel: "Free Tier (250/mo) · Paid Optional",
    monthlyQuota: 250,
  },
  amazon_creators: {
    enabled: true,
    priority: 10,
    pricingTier: "free",
    pricingLabel: "Free (Partner Approval Required)",
    monthlyQuota: null,
  },
  flipkart_affiliate: {
    enabled: true,
    priority: 11,
    pricingTier: "free",
    pricingLabel: "Free (Affiliate Approval Required)",
    monthlyQuota: null,
  },
  keepa: {
    enabled: true,
    priority: 20,
    pricingTier: "paid",
    pricingLabel: "Paid Subscription (€49+/mo)",
    monthlyQuota: null,
  },
  ebay_browse: {
    enabled: false,
    priority: 30,
    pricingTier: "free",
    pricingLabel: "Free Developer Tier (Non-India)",
    monthlyQuota: null,
  },
};

const runtimeMap = new Map<Exclude<ProviderId, "demo">, InternalTelemetry>(
  (Object.keys(DEFAULT_META) as Exclude<ProviderId, "demo">[]).map((id) => [
    id,
    {
      ...DEFAULT_META[id],
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      lastSuccessAt: null,
      lastFailedAt: null,
      lastDurationMs: null,
      lastError: null,
      lastErrorAt: null,
    },
  ])
);

interface SerpApiAccountSnapshot {
  checkedAtMs: number;
  ok: boolean;
  planName?: string;
  searchesPerMonth?: number;
  thisMonthUsage?: number;
  planSearchesLeft?: number;
  accountStatus?: string;
  error?: string;
}

let serpApiAccountCache: SerpApiAccountSnapshot | null = null;

interface ServiceCheckSnapshot {
  checkedAtMs: number;
  supabaseOk: boolean;
  supabaseError?: string;
  geminiOk: boolean;
  geminiError?: string;
}

let serviceCheckCache: ServiceCheckSnapshot | null = null;

export function isProviderEnabled(providerId: Exclude<ProviderId, "demo">): boolean {
  return runtimeMap.get(providerId)?.enabled ?? true;
}

export async function setProviderEnabled(
  providerId: Exclude<ProviderId, "demo">,
  enabled: boolean
): Promise<void> {
  const current = runtimeMap.get(providerId);
  if (current) {
    current.enabled = enabled;
    runtimeMap.set(providerId, current);
  }

  try {
    const admin = createAdminClient();
    if (admin) {
      await admin
        .from("providers")
        .update({ is_enabled: enabled })
        .eq("id", providerId);
    }
  } catch {
    // Non-blocking DB sync
  }
}

export async function recordProviderOutcome(
  providerId: ProviderId,
  outcome: {
    ok: boolean;
    status?: string;
    httpStatus?: number;
    durationMs?: number;
    error?: string;
  }
): Promise<void> {
  if (providerId === "demo") return;
  const current = runtimeMap.get(providerId);
  if (!current) return;

  const now = new Date().toISOString();
  current.totalRequests += 1;
  current.lastStatus = outcome.status;
  current.lastHttpStatus = outcome.httpStatus;
  if (typeof outcome.durationMs === "number") {
    current.lastDurationMs = outcome.durationMs;
  }
  if (outcome.ok) {
    current.successfulRequests += 1;
    current.lastSuccessAt = now;
    current.lastError = null;
  } else {
    current.failedRequests += 1;
    current.lastFailedAt = now;
    current.lastError = outcome.error ? sanitizeError(outcome.error) : "Request failed";
    current.lastErrorAt = now;
  }
  runtimeMap.set(providerId, current);

  try {
    const admin = createAdminClient();
    if (admin) {
      await admin
        .from("providers")
        .update({
          last_health_check_at: now,
          last_health_status: outcome.ok ? "healthy" : "error",
          total_requests: current.totalRequests,
          successful_requests: current.successfulRequests,
          failed_requests: current.failedRequests,
          ...(outcome.ok
            ? { last_success_at: now, last_error: null }
            : { last_error: current.lastError, last_error_at: now }),
        })
        .eq("id", providerId);
    }
  } catch {
    // Non-blocking DB sync
  }
}

export async function fetchSerpApiAccountQuota(
  force = false
): Promise<SerpApiAccountSnapshot> {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) {
    return {
      checkedAtMs: Date.now(),
      ok: false,
      error: "SERPAPI_API_KEY not configured",
    };
  }

  if (
    !force &&
    serpApiAccountCache &&
    Date.now() - serpApiAccountCache.checkedAtMs < 60_000
  ) {
    return serpApiAccountCache;
  }

  try {
    const res = await fetch(
      `https://serpapi.com/account.json?api_key=${encodeURIComponent(apiKey)}`,
      { cache: "no-store" }
    );
    const json = (await res.json()) as {
      plan_name?: string;
      searches_per_month?: number;
      this_month_usage?: number;
      plan_searches_left?: number;
      account_status?: string;
      error?: string;
    };

    const snapshot: SerpApiAccountSnapshot = {
      checkedAtMs: Date.now(),
      ok: res.ok && !json.error,
      planName: json.plan_name,
      searchesPerMonth: json.searches_per_month,
      thisMonthUsage: json.this_month_usage,
      planSearchesLeft: json.plan_searches_left,
      accountStatus: json.account_status,
      error: json.error ? sanitizeError(json.error) : undefined,
    };

    serpApiAccountCache = snapshot;
    return snapshot;
  } catch (err) {
    const snapshot: SerpApiAccountSnapshot = {
      checkedAtMs: Date.now(),
      ok: false,
      error: sanitizeError(err),
    };
    serpApiAccountCache = snapshot;
    return snapshot;
  }
}

async function checkCoreServicesHealth(
  force = false
): Promise<ServiceCheckSnapshot> {
  if (
    !force &&
    serviceCheckCache &&
    Date.now() - serviceCheckCache.checkedAtMs < 60_000
  ) {
    return serviceCheckCache;
  }

  let supabaseOk = false;
  let supabaseError: string | undefined;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/categories?select=slug&limit=1`, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      });
      if (res.ok) {
        supabaseOk = true;
      } else {
        const body = await res.text();
        supabaseError = `HTTP ${res.status}: ${body.slice(0, 140)}`;
      }
    } catch (err) {
      supabaseError = sanitizeError(err);
    }
  } else {
    supabaseError = "Missing Supabase credentials";
  }

  let geminiOk = false;
  let geminiError: string | undefined;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          geminiKey
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        geminiOk = true;
      } else {
        geminiError = `Gemini HTTP ${res.status}`;
      }
    } catch (err) {
      geminiError = sanitizeError(err);
    }
  } else {
    geminiError = "Missing GEMINI_API_KEY";
  }

  serviceCheckCache = {
    checkedAtMs: Date.now(),
    supabaseOk,
    supabaseError,
    geminiOk,
    geminiError,
  };
  return serviceCheckCache;
}

export async function getAllProviderIntegrations(options?: {
  refreshLiveChecks?: boolean;
}): Promise<{
  providers: FullProviderIntegrationStatus[];
  services: ServiceIntegrationStatus[];
}> {
  // Sync enabled/telemetry from DB if available
  try {
    const admin = createAdminClient();
    if (admin) {
      const { data: rows } = await admin.from("providers").select("*");
      for (const row of rows ?? []) {
        const id = row.id as Exclude<ProviderId, "demo">;
        const cur = runtimeMap.get(id);
        if (!cur) continue;
        cur.enabled = Boolean(row.is_enabled);
        if (typeof row.priority === "number") cur.priority = row.priority;
        if (typeof row.monthly_quota === "number") cur.monthlyQuota = row.monthly_quota;
        if (typeof row.total_requests === "number" && row.total_requests > cur.totalRequests) {
          cur.totalRequests = row.total_requests;
          cur.successfulRequests = row.successful_requests ?? cur.successfulRequests;
          cur.failedRequests = row.failed_requests ?? cur.failedRequests;
        }
        if (row.last_success_at && (!cur.lastSuccessAt || row.last_success_at > cur.lastSuccessAt)) {
          cur.lastSuccessAt = row.last_success_at;
        }
        if (row.last_error && !cur.lastError) {
          cur.lastError = row.last_error;
          cur.lastErrorAt = row.last_error_at ?? null;
        }
        runtimeMap.set(id, cur);
      }
    }
  } catch {
    // Fallback gracefully to in-memory runtimeMap
  }

  const [serpAccount, coreHealth] = await Promise.all([
    fetchSerpApiAccountQuota(options?.refreshLiveChecks),
    checkCoreServicesHealth(options?.refreshLiveChecks),
  ]);

  const baseConfigs = getProviderConfigStatuses();
  const providers: FullProviderIntegrationStatus[] = baseConfigs
    .map((cfg) => {
      const id = cfg.id as Exclude<ProviderId, "demo">;
      const rt = runtimeMap.get(id)!;

      let apiUsage = rt.totalRequests;
      let remainingQuota: number | null = null;
      let monthlyQuota = rt.monthlyQuota;
      let quotaLabel = "Partner / API-tiered";
      let authStatus: AuthStatus = "Credentials Missing";
      let connectionStatus: ConnectionStatus = "MISSING CREDENTIALS";

      if (!rt.enabled) {
        authStatus = cfg.configured ? "Configured (Unverified)" : "Disabled";
        connectionStatus = "DISABLED";
      } else if (!cfg.configured) {
        authStatus = "Credentials Missing";
        connectionStatus =
          id === "amazon_creators" || id === "flipkart_affiliate"
            ? "AUTHORIZATION REQUIRED"
            : "MISSING CREDENTIALS";
      } else if (id === "serpapi") {
        if (serpAccount.ok) {
          apiUsage = serpAccount.thisMonthUsage ?? rt.totalRequests;
          remainingQuota = serpAccount.planSearchesLeft ?? null;
          monthlyQuota = serpAccount.searchesPerMonth ?? 250;
          quotaLabel =
            remainingQuota !== null && monthlyQuota !== null
              ? `${remainingQuota} / ${monthlyQuota} left (${serpAccount.planName || "Free Plan"})`
              : "Active";
          authStatus = "Authenticated";
          connectionStatus =
            rt.lastStatus === "rate_limited"
              ? "RATE LIMITED"
              : rt.lastStatus === "timeout"
                ? "TEMPORARILY UNAVAILABLE"
                : "CONNECTED";
        } else {
          authStatus = "Auth Error";
          connectionStatus = "ERROR";
        }
      } else {
        if (rt.lastStatus === "rate_limited" || rt.lastHttpStatus === 429) {
          connectionStatus = "RATE LIMITED";
          authStatus = "Authenticated";
        } else if (rt.lastHttpStatus === 401 || rt.lastHttpStatus === 403) {
          connectionStatus = "AUTHORIZATION REQUIRED";
          authStatus = "Authorization Required";
        } else if (rt.lastStatus === "timeout" || (rt.lastHttpStatus && rt.lastHttpStatus >= 500)) {
          connectionStatus = "TEMPORARILY UNAVAILABLE";
          authStatus = "Configured (Unverified)";
        } else if (rt.lastError) {
          connectionStatus = "ERROR";
          authStatus = "Auth Error";
        } else if (rt.lastSuccessAt) {
          connectionStatus = "CONNECTED";
          authStatus = "Authenticated";
        } else {
          connectionStatus = "TEMPORARILY UNAVAILABLE";
          authStatus = "Configured (Unverified)";
        }
      }

      const lastError =
        id === "serpapi" && serpAccount.error && !serpAccount.ok
          ? serpAccount.error
          : rt.lastError;

      return {
        ...cfg,
        enabled: rt.enabled,
        priority: rt.priority,
        isPrimary: id === "serpapi",
        pricingTier: rt.pricingTier,
        pricingLabel: rt.pricingLabel,
        apiUsage,
        remainingQuota,
        monthlyQuota,
        quotaLabel,
        lastSuccessAt: rt.lastSuccessAt,
        lastFailedAt: rt.lastFailedAt,
        lastDurationMs: rt.lastDurationMs,
        lastError,
        lastErrorAt: rt.lastErrorAt,
        totalRequests: rt.totalRequests,
        successfulRequests: rt.successfulRequests,
        failedRequests: rt.failedRequests,
        authStatus,
        connectionStatus,
      };
    })
    .sort((a, b) => a.priority - b.priority);

  const services: ServiceIntegrationStatus[] = [
    {
      id: "supabase",
      name: "Supabase (PostgreSQL + Auth + RLS)",
      category: "Database & Auth",
      pricingLabel: "Free Tier (500MB DB, 50k MAU)",
      configured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ),
      enabled: true,
      connectionStatus: coreHealth.supabaseOk
        ? "CONNECTED"
        : process.env.NEXT_PUBLIC_SUPABASE_URL
          ? "ERROR"
          : "MISSING CREDENTIALS",
      authStatus: coreHealth.supabaseOk
        ? "Authenticated"
        : process.env.NEXT_PUBLIC_SUPABASE_URL
          ? "Auth Error"
          : "Credentials Missing",
      missingEnvVars: [
        ...(process.env.NEXT_PUBLIC_SUPABASE_URL ? [] : ["NEXT_PUBLIC_SUPABASE_URL"]),
        ...(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
          ? []
          : ["NEXT_PUBLIC_SUPABASE_ANON_KEY"]),
        ...(process.env.SUPABASE_SERVICE_ROLE_KEY
          ? []
          : ["SUPABASE_SERVICE_ROLE_KEY"]),
      ],
      apiUsage: null,
      remainingQuota: "500 MB DB / 50k MAU",
      lastSuccessAt: coreHealth.supabaseOk ? new Date(coreHealth.checkedAtMs).toISOString() : null,
      lastError: coreHealth.supabaseError ?? null,
    },
    {
      id: "gemini",
      name: "Google Gemini API (gemini-3.8-flash)",
      category: "AI Buying Assistant",
      pricingLabel: "Free Tier Available",
      configured: Boolean(process.env.GEMINI_API_KEY),
      enabled: Boolean(process.env.GEMINI_API_KEY),
      connectionStatus: coreHealth.geminiOk
        ? "CONNECTED"
        : process.env.GEMINI_API_KEY
          ? "ERROR"
          : "MISSING CREDENTIALS",
      authStatus: coreHealth.geminiOk
        ? "Authenticated"
        : process.env.GEMINI_API_KEY
          ? "Auth Error"
          : "Credentials Missing",
      missingEnvVars: process.env.GEMINI_API_KEY ? [] : ["GEMINI_API_KEY"],
      apiUsage: null,
      remainingQuota: "Free tier rate-limited",
      lastSuccessAt: coreHealth.geminiOk ? new Date(coreHealth.checkedAtMs).toISOString() : null,
      lastError: coreHealth.geminiError ?? null,
    },
    {
      id: "resend",
      name: "Resend Email API",
      category: "Price Alert Emails",
      pricingLabel: "Free Tier (3,000 emails/mo)",
      configured: Boolean(process.env.RESEND_API_KEY),
      enabled: Boolean(process.env.RESEND_API_KEY),
      connectionStatus: process.env.RESEND_API_KEY
        ? "CONNECTED"
        : "MISSING CREDENTIALS",
      authStatus: process.env.RESEND_API_KEY
        ? "Configured (Unverified)"
        : "Credentials Missing",
      missingEnvVars: process.env.RESEND_API_KEY ? [] : ["RESEND_API_KEY"],
      apiUsage: null,
      remainingQuota: "3,000 / month free",
      lastSuccessAt: null,
      lastError: null,
    },
  ];

  return { providers, services };
}
