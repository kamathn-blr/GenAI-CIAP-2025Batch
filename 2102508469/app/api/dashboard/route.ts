import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config/env";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 200 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [
    profileRes,
    wishlistRes,
    alertsRes,
    comparisonsRes,
    recentlyViewedRes,
    searchHistoryRes,
    notificationsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("wishlist_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("price_alerts")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("comparisons")
      .select("*, comparison_items(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("recently_viewed")
      .select("*")
      .eq("user_id", user.id)
      .order("viewed_at", { ascending: false })
      .limit(10),
    supabase
      .from("search_history")
      .select("*")
      .eq("user_id", user.id)
      .order("searched_at", { ascending: false })
      .limit(12),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return NextResponse.json({
    configured: true,
    user: { id: user.id, email: user.email },
    profile: profileRes.data,
    wishlist: wishlistRes.data ?? [],
    alerts: alertsRes.data ?? [],
    comparisons: comparisonsRes.data ?? [],
    recentlyViewed: recentlyViewedRes.data ?? [],
    searchHistory: searchHistoryRes.data ?? [],
    notifications: notificationsRes.data ?? [],
  });
}
