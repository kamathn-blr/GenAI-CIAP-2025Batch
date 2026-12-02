import "server-only";
import {
  isDemoModeEnabled,
  isGeminiConfigured,
  isResendConfigured,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/config/env";
import {
  getAllProviderIntegrations,
  type FullProviderIntegrationStatus,
  type ServiceIntegrationStatus,
} from "@/lib/providers/provider-config-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export interface AdminOverviewData {
  authorized: boolean;
  reason?: string;
  needsGrantsSql?: boolean;
  stats: {
    usersCount: number;
    productsCount: number;
    offersCount: number;
    activeAlertsCount: number;
    categoriesCount: number;
  };
  providers: FullProviderIntegrationStatus[];
  services: ServiceIntegrationStatus[];
  serviceStatus: {
    supabase: boolean;
    supabaseAdmin: boolean;
    gemini: boolean;
    resend: boolean;
    demoMode: boolean;
  };
  recentSyncLogs: {
    id: string;
    provider_id: string;
    operation: string;
    query_or_target: string | null;
    status: string;
    http_status: number | null;
    duration_ms: number | null;
    items_returned: number | null;
    error_message: string | null;
    created_at: string;
  }[];
  recentUsers: {
    id: string;
    email: string | null;
    full_name: string | null;
    role: string;
    created_at: string;
  }[];
}

export async function verifyAdminSession(): Promise<{
  authorized: boolean;
  reason?: string;
  needsGrantsSql?: boolean;
  userId?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      authorized: false,
      reason:
        "Supabase Auth is not configured. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY, then sign in with an admin account (profiles.role = 'admin').",
    };
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return {
      authorized: false,
      reason: "Authentication required. Please log in with an administrator account.",
    };
  }

  const reader = createAdminClient() ?? supabase;
  const { data: profile, error } = await reader
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error?.code === "42501") {
    return {
      authorized: false,
      needsGrantsSql: true,
      reason:
        "Database role permissions are missing (PostgreSQL 42501). Run supabase/migrations/0003_grants_and_provider_config.sql in the Supabase SQL Editor, then ensure your profile has role = 'admin'.",
    };
  }

  if (profile?.role !== "admin") {
    return {
      authorized: false,
      reason:
        "Forbidden: Your account does not have role = 'admin' in public.profiles. Promote your user via Supabase SQL Editor to access admin telemetry.",
    };
  }

  return { authorized: true, userId: user.id };
}

export async function getAdminOverviewServer(options?: {
  refreshLiveChecks?: boolean;
}): Promise<AdminOverviewData> {
  const [{ providers, services }, authCheck] = await Promise.all([
    getAllProviderIntegrations({ refreshLiveChecks: options?.refreshLiveChecks }),
    verifyAdminSession(),
  ]);

  const serviceStatus = {
    supabase: isSupabaseConfigured(),
    supabaseAdmin: isSupabaseAdminConfigured(),
    gemini: isGeminiConfigured(),
    resend: isResendConfigured(),
    demoMode: isDemoModeEnabled(),
  };

  if (!authCheck.authorized) {
    return {
      authorized: false,
      reason: authCheck.reason,
      needsGrantsSql: authCheck.needsGrantsSql,
      stats: {
        usersCount: 0,
        productsCount: 0,
        offersCount: 0,
        activeAlertsCount: 0,
        categoriesCount: 8,
      },
      providers,
      services,
      serviceStatus,
      recentSyncLogs: [],
      recentUsers: [],
    };
  }

  const { supabase } = await getAuthenticatedUser();
  const admin = createAdminClient() ?? supabase!;
  const [
    usersRes,
    productsRes,
    offersRes,
    alertsRes,
    categoriesRes,
    logsRes,
    recentUsersRes,
  ] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("products").select("id", { count: "exact", head: true }),
    admin.from("product_offers").select("id", { count: "exact", head: true }),
    admin
      .from("price_alerts")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin.from("categories").select("id", { count: "exact", head: true }),
    admin
      .from("provider_sync_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("profiles")
      .select("id, email, full_name, role, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  return {
    authorized: true,
    stats: {
      usersCount: usersRes.count ?? 0,
      productsCount: productsRes.count ?? 0,
      offersCount: offersRes.count ?? 0,
      activeAlertsCount: alertsRes.count ?? 0,
      categoriesCount: categoriesRes.count ?? 8,
    },
    providers,
    services,
    serviceStatus,
    recentSyncLogs: (logsRes.data ?? []) as AdminOverviewData["recentSyncLogs"],
    recentUsers: (recentUsersRes.data ?? []) as AdminOverviewData["recentUsers"],
  };
}
