import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/providers/rate-limiter";
import { refreshProductById } from "@/lib/services/product-service";
import { sanitizeError } from "@/lib/utils";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`api:refresh:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for live refresh. Please wait." },
      { status: 429 }
    );
  }

  try {
    const { id } = await context.params;
    const result = await refreshProductById(decodeURIComponent(id));
    if (!result.product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
