import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/config/env";
import { getProductById } from "@/lib/services/product-service";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { sanitizeError } from "@/lib/utils";

const addWishlistSchema = z.object({
  productId: z.string().min(1),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { items: [], configured: false, error: "Supabase is not configured." },
      { status: 200 }
    );
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const { data, error } = await supabase
      .from("wishlist_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const enriched = await Promise.all(
      (data ?? []).map(async (item) => {
        const live = await getProductById(item.external_product_key);
        return {
          ...item,
          liveProduct: live,
        };
      })
    );

    return NextResponse.json({ items: enriched, configured: true });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured. Sign-in persistence requires Supabase." },
      { status: 503 }
    );
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = addWishlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid productId" }, { status: 400 });
    }

    const product = await getProductById(parsed.data.productId);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    let { data: wishlist } = await supabase
      .from("wishlists")
      .select("id")
      .eq("user_id", user.id)
      .eq("name", "Saved Products")
      .maybeSingle();

    if (!wishlist) {
      const created = await supabase
        .from("wishlists")
        .insert({ user_id: user.id, name: "Saved Products" })
        .select("id")
        .single();
      wishlist = created.data;
    }

    if (!wishlist?.id) {
      return NextResponse.json({ error: "Failed to initialize wishlist" }, { status: 500 });
    }

    const { data: item, error } = await supabase
      .from("wishlist_items")
      .upsert(
        {
          wishlist_id: wishlist.id,
          user_id: user.id,
          external_product_key: product.id,
          product_snapshot: {
            id: product.id,
            slug: product.slug,
            name: product.name,
            brand: product.brand,
            category: product.category,
            imageUrl: product.imageUrl,
            bestPrice: product.bestPrice,
            bestOriginalPrice: product.bestOriginalPrice,
            lowestPriceRetailer: product.lowestPriceRetailer,
            currency: product.currency,
            isDemo: product.isDemo,
          },
          saved_price: product.bestPrice,
          currency: product.currency,
        },
        { onConflict: "user_id,external_product_key" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
