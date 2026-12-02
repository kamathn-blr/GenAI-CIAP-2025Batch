import { NextRequest, NextResponse } from "next/server";
import { getProductById } from "@/lib/services/product-service";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { sanitizeError } from "@/lib/utils";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const product = await getProductById(decodeURIComponent(id));
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Track recently viewed if authenticated
    try {
      const { supabase, user } = await getAuthenticatedUser();
      if (supabase && user) {
        await supabase.from("recently_viewed").upsert(
          {
            user_id: user.id,
            external_product_key: product.id,
            product_snapshot: {
              id: product.id,
              slug: product.slug,
              name: product.name,
              brand: product.brand,
              imageUrl: product.imageUrl,
              bestPrice: product.bestPrice,
              currency: product.currency,
              isDemo: product.isDemo,
            },
            viewed_at: new Date().toISOString(),
          },
          { onConflict: "user_id,external_product_key" }
        );
      }
    } catch {
      // Non-blocking
    }

    return NextResponse.json({ product });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
