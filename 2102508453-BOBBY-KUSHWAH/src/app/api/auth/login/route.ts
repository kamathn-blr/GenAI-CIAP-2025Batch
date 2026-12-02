import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL, STAFF_EMAIL } from "@/lib/auth-guard";
import { StrictLoginSchema } from "@/lib/validations";

/**
 * POST /api/auth/login
 * Strict allowlist login for:
 * - Admin: ujwalm.guttedar@intellipaat.com only
 * - Staff: navaneeth.kamath@intellipaat.com only
 * - Student: active USN in public.allowed_students + registered password
 */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = StrictLoginSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login request." },
        { status: 400 }
      );
    }

    const { role, password } = parsed.data;
    const admin = createAdminClient();
    let targetEmail = "";

    if (role === "admin") {
      const email = (parsed.data.email || "").trim().toLowerCase();
      if (email !== ADMIN_EMAIL) {
        return NextResponse.json(
          { error: "Access denied: Only authorized Administrator credentials are allowed." },
          { status: 403 }
        );
      }
      targetEmail = ADMIN_EMAIL;
    } else if (role === "staff") {
      const email = (parsed.data.email || "").trim().toLowerCase();
      if (email !== STAFF_EMAIL) {
        return NextResponse.json(
          { error: "Access denied: Only authorized Maintenance Staff credentials are allowed." },
          { status: 403 }
        );
      }
      targetEmail = STAFF_EMAIL;
    } else {
      const usn = (parsed.data.usn || "").trim().toUpperCase();
      if (!usn) {
        return NextResponse.json(
          { error: "USN is required for Student login." },
          { status: 400 }
        );
      }

      const { data: allowed } = await admin
        .from("allowed_students")
        .select("usn, full_name, branch, is_active")
        .eq("usn", usn)
        .eq("is_active", true)
        .maybeSingle();

      if (!allowed) {
        return NextResponse.json(
          { error: `Access denied: USN '${usn}' is not authorized in the IST-2025 roster.` },
          { status: 403 }
        );
      }

      const { data: stuProfile } = await admin
        .from("profiles")
        .select("id, email, is_active, role")
        .ilike("student_id", allowed.usn)
        .maybeSingle();

      if (!stuProfile) {
        return NextResponse.json(
          {
            error: `USN recognized (${allowed.full_name}), but you have not registered yet. Please complete Student Registration first.`,
            needsRegistration: true,
            usn: allowed.usn,
            fullName: allowed.full_name,
          },
          { status: 404 }
        );
      }

      if (stuProfile.is_active === false || stuProfile.role !== "student") {
        return NextResponse.json(
          { error: "This student account has been deactivated." },
          { status: 403 }
        );
      }

      targetEmail = stuProfile.email;
    }

    const serverSupabase = createServerSupabaseClient();
    const { data: authData, error: authErr } =
      await serverSupabase.auth.signInWithPassword({
        email: targetEmail,
        password,
      });

    if (authErr || !authData?.user) {
      return NextResponse.json(
        { error: "Invalid credentials. Please check your password and try again." },
        { status: 401 }
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("id, full_name, email, role, department, student_id, phone, is_active")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (!profile || profile.is_active === false || profile.role !== role) {
      await serverSupabase.auth.signOut();
      return NextResponse.json(
        { error: "Account role verification failed." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      message: `Welcome, ${profile.full_name}!`,
      user: {
        id: profile.id,
        name: profile.full_name,
        email: profile.email,
        role: profile.role,
        department: profile.department,
        usn: profile.student_id,
        phone: profile.phone,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Authentication failed." },
      { status: 500 }
    );
  }
}
