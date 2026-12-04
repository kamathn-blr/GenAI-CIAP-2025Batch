import { z } from "zod";
import { hash } from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth-session";
import { error, json } from "@/lib/http";
import { enforceRateLimit } from "@/lib/abuse";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128),
}).refine((input) => input.password === input.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

function isDuplicateEmail(cause: unknown) {
  return typeof cause === "object" && cause !== null && "code" in cause && cause.code === "P2002";
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "signup", 5);
  if (limited) return limited;

  const raw = await request.text();
  if (raw.length > 2_048) return error("PAYLOAD_TOO_LARGE", "Sign-up details are too long.", 413);

  let input;
  try {
    input = schema.parse(JSON.parse(raw));
  } catch (cause) {
    return error("VALIDATION_ERROR", "Check your name, email and password details.", 400, cause instanceof z.ZodError ? cause.issues : undefined);
  }

  if (Buffer.byteLength(input.password, "utf8") > 72) {
    return error("VALIDATION_ERROR", "Password must be 72 UTF-8 bytes or fewer.", 400);
  }

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: await hash(input.password, 12),
        role: Role.STUDENT,
      },
    });

    await createSession(user);
    return json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, 201);
  } catch (cause) {
    if (isDuplicateEmail(cause)) return error("ACCOUNT_EXISTS", "An account with this email may already exist. Try signing in.", 409);
    return error("SIGNUP_FAILED", "We could not create your account right now. Please try again.", 500);
  }
}
