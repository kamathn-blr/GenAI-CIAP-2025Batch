import { NextRequest, NextResponse } from "next/server";
import { getProductPriceHistory } from "@/lib/services/product-service";
import { sanitizeError } from "@/lib/utils";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await getProductPriceHistory(decodeURIComponent(id));
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
