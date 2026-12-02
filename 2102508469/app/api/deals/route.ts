import { NextRequest, NextResponse } from "next/server";
import { getDealsCatalog } from "@/lib/services/product-service";
import { sanitizeError } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const category = request.nextUrl.searchParams.get("category") || undefined;
    const result = await getDealsCatalog(category);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
