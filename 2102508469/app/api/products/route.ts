import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchProductsCatalog } from "@/lib/services/product-service";
import { sanitizeError } from "@/lib/utils";

const querySchema = z.object({
  q: z.string().max(150).optional().default(""),
  category: z.string().max(40).optional(),
  brand: z.string().max(50).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  minDiscount: z.coerce.number().min(0).max(100).optional(),
  retailer: z.string().max(60).optional(),
  availability: z
    .enum(["all", "in_stock", "limited", "out_of_stock", "preorder", "unknown"])
    .optional(),
  sort: z
    .enum([
      "relevance",
      "price_asc",
      "price_desc",
      "rating",
      "discount",
      "popularity",
      "newest",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

export async function GET(request: NextRequest) {
  try {
    const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsed = querySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await searchProductsCatalog({
      query: parsed.data.q,
      category: parsed.data.category,
      brand: parsed.data.brand,
      minPrice: parsed.data.minPrice,
      maxPrice: parsed.data.maxPrice,
      minRating: parsed.data.minRating,
      minDiscount: parsed.data.minDiscount,
      retailer: parsed.data.retailer,
      availability: parsed.data.availability,
      sort: parsed.data.sort,
      page: parsed.data.page,
      limit: parsed.data.limit,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
