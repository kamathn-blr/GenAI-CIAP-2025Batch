import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchSerpApiAccountQuota,
  getAllProviderIntegrations,
  recordProviderOutcome,
  setProviderEnabled,
} from "@/lib/providers/provider-config-store";
import { getAllProviders } from "@/lib/providers/provider-registry";
import { verifyAdminSession } from "@/lib/services/admin-service";
import type { ProviderId } from "@/lib/types/product";
import { sanitizeError } from "@/lib/utils";

const toggleSchema = z.object({
  providerId: z.enum([
    "serpapi",
    "amazon_creators",
    "flipkart_affiliate",
    "keepa",
    "ebay_browse",
  ]),
  enabled: z.boolean(),
});

const testSchema = z.object({
  action: z.literal("test"),
  providerId: z.enum([
    "serpapi",
    "amazon_creators",
    "flipkart_affiliate",
    "keepa",
    "ebay_browse",
  ]),
});

export async function GET(request: NextRequest) {
  const auth = await verifyAdminSession();
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.reason || "Forbidden" },
      { status: 403 }
    );
  }

  const refresh = request.nextUrl.searchParams.get("refresh") === "true";
  const data = await getAllProviderIntegrations({ refreshLiveChecks: refresh });
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdminSession();
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.reason || "Forbidden" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid provider toggle payload" },
        { status: 400 }
      );
    }

    await setProviderEnabled(parsed.data.providerId, parsed.data.enabled);
    const updated = await getAllProviderIntegrations();
    return NextResponse.json({
      ok: true,
      ...updated,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAdminSession();
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.reason || "Forbidden" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid provider test payload" },
        { status: 400 }
      );
    }

    const providerId = parsed.data.providerId as Exclude<ProviderId, "demo">;

    // For SerpApi, use the free Account API (/account.json) so testing never wastes monthly search quota
    if (providerId === "serpapi") {
      const account = await fetchSerpApiAccountQuota(true);
      await recordProviderOutcome("serpapi", {
        ok: account.ok,
        error: account.error,
      });
      const updated = await getAllProviderIntegrations();
      return NextResponse.json({
        ok: account.ok,
        message: account.ok
          ? `SerpApi connected (${account.planName}, ${account.planSearchesLeft}/${account.searchesPerMonth} searches left).`
          : account.error || "SerpApi verification failed",
        ...updated,
      });
    }

    const adapter = getAllProviders().find((p) => p.id === providerId);
    if (!adapter || !adapter.isConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          message: `Provider ${providerId} is missing required credentials.`,
        },
        { status: 400 }
      );
    }

    const res = await adapter.searchProducts("smartphone", { limit: 1 });
    await recordProviderOutcome(providerId, { ok: res.ok, error: res.error });
    const updated = await getAllProviderIntegrations();

    return NextResponse.json({
      ok: res.ok,
      message: res.ok
        ? `${adapter.name} verified (${res.data.length} sample result).`
        : res.error || "Connection test failed",
      ...updated,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
