import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { compareProducts } from "@/lib/services/comparison-service";
import { getProductById } from "@/lib/services/product-service";
import type { NormalizedProduct } from "@/lib/types/product";
import { sanitizeError } from "@/lib/utils";

const compareBodySchema = z.object({
  productIds: z.array(z.string().min(1)).min(1).max(4),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = compareBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide 1 to 4 valid productIds", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const resolved = await Promise.all(
      parsed.data.productIds.map((id) => getProductById(id))
    );
    const products = resolved.filter((p): p is NormalizedProduct => p !== null);

    const comparison = compareProducts(products);
    return NextResponse.json(comparison);
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
