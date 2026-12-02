import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UserRole } from "@/types";

export const ADMIN_EMAIL = "ujwalm.guttedar@intellipaat.com";
export const STAFF_EMAIL = "navaneeth.kamath@intellipaat.com";

export const ADMIN_DEFAULT_NAME = "Ujwal M Guttedar";
export const STAFF_DEFAULT_NAME = "Navaneeth Kamath";

export interface VerifiedSessionUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  department: string;
  phone?: string | null;
  usn?: string | null;
  employeeId?: string | null;
}

export function isPrivilegedAllowlistedEmail(
  email: string,
  expectedRole?: UserRole
): boolean {
  const normalized = email.trim().toLowerCase();
  if (expectedRole === "admin") return normalized === ADMIN_EMAIL;
  if (expectedRole === "staff") return normalized === STAFF_EMAIL;
  return normalized === ADMIN_EMAIL || normalized === STAFF_EMAIL;
}

/**
 * Verifies the active Supabase SSR session and confirms membership against the
 * exclusive Admin/Staff emails or active IST-2025 allowlisted student USN table.
 */
export async function verifyAuthenticatedSession(): Promise<VerifiedSessionUser | null> {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email) {
      return null;
    }

    const admin = createAdminClient();
    const { data: profile, error: profError } = await admin
      .from("profiles")
      .select(
        "id, email, full_name, role, department, phone, student_id, employee_id, is_active"
      )
      .eq("id", user.id)
      .maybeSingle();

    if (profError || !profile || profile.is_active === false) {
      return null;
    }

    const emailLower = profile.email.trim().toLowerCase();

    if (profile.role === "admin") {
      if (emailLower !== ADMIN_EMAIL) return null;
      return {
        id: profile.id,
        email: profile.email,
        role: "admin",
        fullName: profile.full_name,
        department: profile.department || "Campus Administration",
        phone: profile.phone,
        employeeId: profile.employee_id,
      };
    }

    if (profile.role === "staff") {
      if (emailLower !== STAFF_EMAIL) return null;
      return {
        id: profile.id,
        email: profile.email,
        role: "staff",
        fullName: profile.full_name,
        department: profile.department || "Maintenance & Operations",
        phone: profile.phone,
        employeeId: profile.employee_id,
      };
    }

    if (profile.role === "student" && profile.student_id) {
      const normalizedUsn = profile.student_id.trim().toUpperCase();
      const { data: allowed } = await admin
        .from("allowed_students")
        .select("usn, full_name, branch, is_active")
        .eq("usn", normalizedUsn)
        .eq("is_active", true)
        .maybeSingle();

      if (!allowed) return null;

      return {
        id: profile.id,
        email: profile.email,
        role: "student",
        fullName: allowed.full_name,
        department: allowed.branch || profile.department || "IST-2025",
        phone: profile.phone,
        usn: allowed.usn,
      };
    }

    return null;
  } catch {
    return null;
  }
}
