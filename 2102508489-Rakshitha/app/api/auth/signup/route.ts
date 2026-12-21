import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, sessionCookie } from "@/lib/session";
import { createAuthClient, supabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  if (!process.env.HEALTHMATE_SESSION_SECRET) {
    return NextResponse.json({ error: "Sign-up is not configured. Add HEALTHMATE_SESSION_SECRET in Vercel." }, { status: 503 });
  }
  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 120) : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });

  const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !created.user) {
    const taken = /already|registered|exists/i.test(error?.message ?? "");
    return NextResponse.json({ error: taken ? "An account with this email already exists. Sign in instead." : (error?.message ?? "Could not create account.") }, { status: taken ? 409 : 400 });
  }

  await supabaseAdmin.from("patient_profiles").insert({ user_id: created.user.id, full_name: fullName || null });

  // Confirm the password works the same way login does, then start the session.
  const { error: signInError } = await createAuthClient().auth.signInWithPassword({ email, password });
  if (signInError) return NextResponse.json({ error: "Account created. Please sign in." }, { status: 201 });

  const response = NextResponse.json({ success: true }, { status: 201 });
  response.cookies.set(sessionCookie.name, createSessionToken(created.user.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionCookie.maxAge,
  });
  return response;
}
