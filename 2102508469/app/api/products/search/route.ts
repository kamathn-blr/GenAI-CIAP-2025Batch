import { NextRequest, NextResponse } from "next/server";
import { GET as getProducts } from "@/app/api/products/route";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/providers/rate-limiter";

export async function GET(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`api:search:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const response = await getProducts(request);

  // Record search history asynchronously if user is authenticated
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (query && response.ok) {
    try {
      const cloned = response.clone();
      const body = (await cloned.json()) as { total?: number };
      const { supabase, user } = await getAuthenticatedUser();
      if (supabase && user) {
        await supabase.from("search_history").insert({
          user_id: user.id,
          query: query.slice(0, 150),
          category_slug: request.nextUrl.searchParams.get("category") || null,
          result_count: body.total ?? 0,
        });
      }
    } catch {
      // Non-blocking search history log
    }
  }

  return response;
}
