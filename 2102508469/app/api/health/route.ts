import { NextResponse } from "next/server";
import {
  isDemoModeEnabled,
  isGeminiConfigured,
  isResendConfigured,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/config/env";
import { getAllProviderIntegrations } from "@/lib/providers/provider-config-store";

export async function GET() {
  const { providers, services } = await getAllProviderIntegrations();

  return NextResponse.json({
    ok: true,
    service: "PriceWise API",
    timestamp: new Date().toISOString(),
    demoMode: isDemoModeEnabled(),
    integrations: {
      supabase: isSupabaseConfigured(),
      supabaseAdmin: isSupabaseAdminConfigured(),
      gemini: isGeminiConfigured(),
      resend: isResendConfigured(),
      providers,
      services,
    },
  });
}
