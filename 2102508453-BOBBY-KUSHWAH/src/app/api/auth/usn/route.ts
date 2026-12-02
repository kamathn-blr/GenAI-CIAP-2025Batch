import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/auth/usn?usn=2102508453
 * Validates a single USN against the authoritative allowed_students table
 * and returns the official student name + branch + registration status.
 */
export async function GET(req: NextRequest) {
  try {
    const rawUsn = new URL(req.url).searchParams.get("usn") || "";
    const usn = rawUsn.trim().toUpperCase();

    if (!usn || usn.length < 5) {
      return NextResponse.json(
        { allowed: false, message: "Enter a valid USN." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: student, error } = await admin
      .from("allowed_students")
      .select("usn, full_name, branch, is_active")
      .eq("usn", usn)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !student) {
      return NextResponse.json(
        {
          allowed: false,
          message: `USN '${usn}' is not in the authorized IST-2025 student roster.`,
        },
        { status: 404 }
      );
    }

    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .ilike("student_id", student.usn)
      .maybeSingle();

    return NextResponse.json({
      allowed: true,
      usn: student.usn,
      fullName: student.full_name,
      branch: student.branch || "IST-2025",
      alreadyRegistered: Boolean(existingProfile),
    });
  } catch (err: any) {
    return NextResponse.json(
      { allowed: false, message: err?.message || "Failed to look up USN." },
      { status: 500 }
    );
  }
}
