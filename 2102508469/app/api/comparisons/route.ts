import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/config/env";
import { getProductById } from "@/lib/services/product-service";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { sanitizeError } from "@/lib/utils";

const saveComparisonSchema = z.object({
  title: z.string().min(1).max(120),
  productIds: z.array(z.string().min(1)).min(2).max(4),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ comparisons: [], configured: false });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("comparisons")
    .select("*, comparison_items(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ comparisons: data ?? [], configured: true });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = saveComparisonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid comparison payload" }, { status: 400 });
    }

    const products = (
      await Promise.all(parsed.data.productIds.map((id) => getProductById(id)))
    ).filter((p): p is NonNullable<typeof p> => p !== null);

    if (products.length < 2) {
      return NextResponse.json({ error: "At least 2 valid products required" }, { status: 400 });
    }

    const { data: comp, error: compErr } = await supabase
      .from("comparisons")
      .insert({
        user_id: user.id,
        title: parsed.data.title,
        category_slug: products[0].category,
      })
      .select("*")
      .single();

    if (compErr || !comp) {
      return NextResponse.json({ error: compErr?.message || "Failed to save comparison" }, { status: 500 });
    }

    await supabase.from("comparison_items").insert(
      products.map((p, index) => ({
        comparison_id: comp.id,
        external_product_key: p.id,
        position: index,
        product_snapshot: {
          id: p.id,
          name: p.name,
          bestPrice: p.bestPrice,
          imageUrl: p.imageUrl,
          isDemo: p.isDemo,
        },
      }))
    );

    return NextResponse.json({ comparison: comp }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
