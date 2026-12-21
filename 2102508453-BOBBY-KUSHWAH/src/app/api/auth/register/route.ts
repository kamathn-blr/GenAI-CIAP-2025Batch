import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isPrivilegedAllowlistedEmail } from "@/lib/auth-guard";
import { RegisterStudentSchema } from "@/lib/validations";

/**
 * POST /api/auth/register
 * Registers an allowlisted IST-2025 student using USN + email + phone + password.
 * Name and branch are populated authoritatively from public.allowed_students.
 */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = RegisterStudentSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const usn = parsed.data.usn.trim().toUpperCase();
    const email = parsed.data.email.trim().toLowerCase();
    const { phone, password } = parsed.data;

    if (isPrivilegedAllowlistedEmail(email)) {
      return NextResponse.json(
        { error: "This email address is reserved for authorized campus staff/admin." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();

    // 1. Confirm USN is in authoritative allowlist
    const { data: allowed, error: allowErr } = await admin
      .from("allowed_students")
      .select("usn, full_name, branch, is_active")
      .eq("usn", usn)
      .eq("is_active", true)
      .maybeSingle();

    if (allowErr || !allowed) {
      return NextResponse.json(
        {
          error: `Registration denied: USN '${usn}' is not in the authorized IST-2025 student roster.`,
        },
        { status: 403 }
      );
    }

    // 2. Enforce 1 account per USN
    const { data: claimedUsn } = await admin
      .from("profiles")
      .select("id")
      .ilike("student_id", allowed.usn)
      .maybeSingle();

    if (claimedUsn) {
      return NextResponse.json(
        {
          error: `USN ${allowed.usn} (${allowed.full_name}) is already registered. Please sign in with your USN and password.`,
        },
        { status: 409 }
      );
    }

    // 3. Enforce unique email
    const { data: claimedEmail } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();

    if (claimedEmail) {
      return NextResponse.json(
        { error: "This email address is already linked to an existing account." },
        { status: 409 }
      );
    }

    // 4. Create Supabase Auth user (trigger also enforces allowlist & fills canonical name/branch)
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: allowed.full_name,
        student_id: allowed.usn,
        department: allowed.branch || "IST-2025",
        phone,
        role: "student",
      },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message || "Failed to register student account." },
        { status: 400 }
      );
    }

    // 5. Immediately establish SSR Auth session cookies for the browser
    const serverSupabase = createServerSupabaseClient();
    const { error: signInErr } = await serverSupabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInErr) {
      return NextResponse.json(
        { error: "Account created, please sign in using your USN and password." },
        { status: 201 }
      );
    }

    return NextResponse.json(
      {
        message: "Registration successful.",
        user: {
          id: created.user.id,
          name: allowed.full_name,
          usn: allowed.usn,
          branch: allowed.branch || "IST-2025",
          email,
          role: "student",
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Registration failed." },
      { status: 500 }
    );
  }
}
