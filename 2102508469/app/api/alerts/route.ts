import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/config/env";
import { getProductById } from "@/lib/services/product-service";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { formatPrice, sanitizeError } from "@/lib/utils";

const createAlertSchema = z.object({
  productId: z.string().min(1),
  targetPrice: z.coerce.number().positive(),
  retailerFilter: z.string().max(60).optional().default("any"),
  notifyInApp: z.boolean().optional().default(true),
  notifyEmail: z.boolean().optional().default(true),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { alerts: [], configured: false },
      { status: 200 }
    );
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const { data, error } = await supabase
      .from("price_alerts")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ alerts: data ?? [], configured: true });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured. Price alerts require Supabase." },
      { status: 503 }
    );
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid alert payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const product = await getProductById(parsed.data.productId);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const { data: alert, error } = await supabase
      .from("price_alerts")
      .insert({
        user_id: user.id,
        external_product_key: product.id,
        product_name: product.name,
        product_image_url: product.imageUrl || null,
        retailer_filter: parsed.data.retailerFilter,
        target_price: parsed.data.targetPrice,
        current_price: product.bestPrice,
        currency: product.currency,
        notify_in_app: parsed.data.notifyInApp,
        notify_email: parsed.data.notifyEmail,
        is_active: true,
        last_checked_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Create confirmation in-app notification
    await supabase.from("notifications").insert({
      user_id: user.id,
      alert_id: alert.id,
      type: "alert_created",
      title: `Alert Active: ${product.name}`,
      message: `We will notify you when ${product.name} reaches ${formatPrice(
        parsed.data.targetPrice,
        product.currency
      )}${
        parsed.data.retailerFilter !== "any"
          ? ` on ${parsed.data.retailerFilter}`
          : ""
      }.`,
      action_url: `/products/${encodeURIComponent(product.id)}`,
    });

    return NextResponse.json({ alert }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
