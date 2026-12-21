import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";

/**
 * POST /api/admin/reset-link
 * Admin-only endpoint that generates a direct, one-time Supabase password recovery URL
 * without consuming Supabase's built-in email rate limit.
 */
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await verifyAuthenticatedSession();
    if (!sessionUser || sessionUser.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only authorized Administrator can generate reset links." },
        { status: sessionUser ? 403 : 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";

    if (!userId) {
      return NextResponse.json({ error: "Field 'userId' is required." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .select("id, email, full_name, student_id, role")
      .eq("id", userId)
      .maybeSingle();

    if (profErr || !profile) {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }

    const requestOrigin = req.nextUrl.origin;
    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
    const baseUrl = (
      requestOrigin && !requestOrigin.includes("0.0.0.0")
        ? requestOrigin
        : configuredUrl || "http://localhost:3000"
    ).replace(/\/$/, "");

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: profile.email,
      options: {
        redirectTo: `${baseUrl}/reset-password`,
      },
    });

    if (linkErr || !linkData?.properties?.action_link) {
      return NextResponse.json(
        { error: linkErr?.message || "Failed to generate recovery link." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      resetLink: linkData.properties.action_link,
      user: {
        id: profile.id,
        name: profile.full_name,
        email: profile.email,
        usn: profile.student_id,
        role: profile.role,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to generate recovery link." },
      { status: 500 }
    );
  }
}
