import { NextRequest, NextResponse } from "next/server";
import { getProductById } from "@/lib/services/product-service";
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

    const sortedOffers = [...product.offers].sort((a, b) => {
      const aTotal = a.estimatedTotal ?? a.currentPrice ?? Infinity;
      const bTotal = b.estimatedTotal ?? b.currentPrice ?? Infinity;
      return aTotal - bTotal;
    });

    return NextResponse.json({
      productId: product.id,
      isDemo: product.isDemo,
      lastUpdatedAt: product.lastUpdatedAt,
      offers: sortedOffers,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
