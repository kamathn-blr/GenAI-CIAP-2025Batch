import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, sessionCookie } from "@/lib/session";
import { createAuthClient } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  if (!process.env.HEALTHMATE_SESSION_SECRET) {
    return NextResponse.json({ error: "Sign-in is not configured. Add HEALTHMATE_SESSION_SECRET in Vercel." }, { status: 503 });
  }
  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });

  let userId: string | undefined;
  try {
    const { data, error } = await createAuthClient().auth.signInWithPassword({ email, password });
    if (error || !data.user) return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    userId = data.user.id;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Sign-in failed." }, { status: 503 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(sessionCookie.name, createSessionToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionCookie.maxAge,
  });
  return response;
}
