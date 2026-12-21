import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { createAdminClient } from "@/lib/supabase/admin";
import { ADMIN_EMAIL, STAFF_EMAIL } from "@/lib/auth-guard";
import { ForgotPasswordSchema } from "@/lib/validations";

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(3, local.length - prefix.length))}@${domain}`;
}

function buildResetEmailHtml(displayName: string, resetUrl: string): string {
  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0f172a;">CampusFix — Update Your Password</h2>
      <p style="color:#475569;font-size:14px;line-height:1.6;">Hello <strong>${displayName}</strong>,</p>
      <p style="color:#475569;font-size:14px;line-height:1.6;">
        We received a request to update the password for your CampusFix account. Click the button below to choose a new password:
      </p>
      <p style="margin:24px 0;">
        <a href="${resetUrl}" style="display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;font-size:14px;">
          Update Password
        </a>
      </p>
      <p style="color:#64748b;font-size:12px;line-height:1.5;">
        If the button doesn&apos;t work, copy and paste this link into your browser:<br />
        <a href="${resetUrl}" style="color:#2563eb;word-break:break-all;">${resetUrl}</a>
      </p>
      <p style="color:#94a3b8;font-size:11px;margin-top:20px;">
        If you did not request this, you can safely ignore this email.
      </p>
    </div>
  `;
}

/**
 * POST /api/auth/forgot-password
 * Sends a secure Supabase password update email ONLY for authorized Admin, Staff, or registered allowlisted Students.
 * Uses Resend or custom SMTP when configured (bypassing Supabase's 2/hr built-in email limit),
 * and falls back gracefully to Supabase Auth's built-in mailer.
 */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = ForgotPasswordSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const { role } = parsed.data;
    const admin = createAdminClient();
    let targetEmail = "";
    let displayName = "";

    if (role === "admin") {
      const email = (parsed.data.email || "").trim().toLowerCase();
      if (email !== ADMIN_EMAIL) {
        return NextResponse.json(
          { error: "Access denied: Only the authorized Administrator email is permitted." },
          { status: 403 }
        );
      }
      targetEmail = ADMIN_EMAIL;
      displayName = "Ujwal M Guttedar";
    } else if (role === "staff") {
      const email = (parsed.data.email || "").trim().toLowerCase();
      if (email !== STAFF_EMAIL) {
        return NextResponse.json(
          { error: "Access denied: Only the authorized Maintenance Staff email is permitted." },
          { status: 403 }
        );
      }
      targetEmail = STAFF_EMAIL;
      displayName = "Navaneeth Kamath";
    } else {
      const usn = (parsed.data.usn || "").trim().toUpperCase();
      if (!usn) {
        return NextResponse.json(
          { error: "Please enter your Student USN." },
          { status: 400 }
        );
      }

      const { data: allowed } = await admin
        .from("allowed_students")
        .select("usn, full_name, is_active")
        .eq("usn", usn)
        .eq("is_active", true)
        .maybeSingle();

      if (!allowed) {
        return NextResponse.json(
          { error: `Access denied: USN '${usn}' is not in the IST-2025 roster.` },
          { status: 403 }
        );
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("email, full_name, is_active")
        .ilike("student_id", allowed.usn)
        .maybeSingle();

      if (!profile) {
        return NextResponse.json(
          {
            error: `USN recognized (${allowed.full_name}), but no account is registered yet. Please complete Student Registration first.`,
          },
          { status: 404 }
        );
      }

      if (profile.is_active === false) {
        return NextResponse.json(
          { error: "This account is suspended. Contact the Administrator." },
          { status: 403 }
        );
      }

      targetEmail = profile.email;
      displayName = allowed.full_name;
    }

    const requestOrigin = req.nextUrl.origin;
    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
    const baseUrl = (
      requestOrigin && !requestOrigin.includes("0.0.0.0")
        ? requestOrigin
        : configuredUrl || "http://localhost:3000"
    ).replace(/\/$/, "");

    const redirectTo = `${baseUrl}/reset-password`;
    const maskedEmail = maskEmailAddress(targetEmail);

    // Path 1: Custom Resend API (no Supabase 2/hr email rate limit)
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: targetEmail,
        options: { redirectTo },
      });

      if (linkErr || !linkData?.properties?.action_link) {
        return NextResponse.json(
          { error: linkErr?.message || "Failed to generate recovery link." },
          { status: 500 }
        );
      }

      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.SMTP_FROM || "CampusFix Support <onboarding@resend.dev>",
          to: [targetEmail],
          subject: "CampusFix — Update Your Password",
          html: buildResetEmailHtml(displayName, linkData.properties.action_link),
        }),
      });

      if (!resendRes.ok) {
        const resendErr = await resendRes.json().catch(() => ({}));
        return NextResponse.json(
          { error: resendErr?.message || "Resend email delivery failed." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        sent: true,
        name: displayName,
        maskedEmail,
        message: `Password update link sent to ${maskedEmail}. Check your inbox (and spam folder) to set a new password.`,
      });
    }

    // Path 2: Custom SMTP via Nodemailer (e.g. Gmail App Password, no Supabase 2/hr rate limit)
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    if (smtpUser && smtpPass) {
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: targetEmail,
        options: { redirectTo },
      });

      if (linkErr || !linkData?.properties?.action_link) {
        return NextResponse.json(
          { error: linkErr?.message || "Failed to generate recovery link." },
          { status: 500 }
        );
      }

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : true,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM || `CampusFix Support <${smtpUser}>`,
        to: targetEmail,
        subject: "CampusFix — Update Your Password",
        html: buildResetEmailHtml(displayName, linkData.properties.action_link),
      });

      return NextResponse.json({
        sent: true,
        name: displayName,
        maskedEmail,
        message: `Password update link sent to ${maskedEmail}. Check your inbox (and spam folder) to set a new password.`,
      });
    }

    // Path 3: Supabase built-in emailer fallback
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const anonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      "";

    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        flowType: "implicit",
      },
    });

    const { error: resetErr } = await anonClient.auth.resetPasswordForEmail(
      targetEmail,
      { redirectTo }
    );

    if (resetErr) {
      const isRateLimited =
        resetErr.status === 429 ||
        resetErr.message?.toLowerCase().includes("rate limit");

      return NextResponse.json(
        {
          error: isRateLimited
            ? "Hourly email limit (2/hr) reached on Supabase's free built-in mailer. Please wait ~1 hour, configure SMTP_USER/SMTP_PASS (or Resend), or ask the Admin (Ujwal) to generate a direct Reset Link in Admin → Manage Users."
            : resetErr.message || "Failed to send password update email.",
          rateLimited: isRateLimited,
        },
        { status: isRateLimited ? 429 : resetErr.status || 400 }
      );
    }

    return NextResponse.json({
      sent: true,
      name: displayName,
      maskedEmail,
      message: `Password update link sent to ${maskedEmail}. Check your inbox (and spam folder) to set a new password.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
