import { cookies } from "next/headers";
import { SignJWT } from "jose";
import type { Role } from "@prisma/client";
import { getEnv } from "@/lib/env";

export async function createSession(user: { id: string; name: string; email: string; role: Role }) {
  const env = getEnv();
  const token = await new SignJWT({ role: user.role, name: user.name, email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .sign(new TextEncoder().encode(env.JWT_SECRET));

  (await cookies()).set("ciap_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 10,
  });
}
