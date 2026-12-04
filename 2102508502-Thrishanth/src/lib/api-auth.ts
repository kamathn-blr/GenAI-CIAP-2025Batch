import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getEnv } from "@/lib/env";
import { error } from "@/lib/http";

export const API_SCOPES = ["chat:write", "kb:read", "tickets:write", "tickets:read", "webhooks:manage"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export type ApiIdentity = { id: string; role: "ADMIN" | "STUDENT"; scopes: string[]; keyId?: string };
const rateCounters = new Map<string, { count: number; resetAt: number }>();

export function createApiKey() {
  const prefix = randomBytes(6).toString("hex").slice(0, 8);
  const secret = randomBytes(32).toString("hex");
  const key = `ciap_live_${prefix}_${secret}`;
  return { key, prefix, hash: createHash("sha256").update(secret).digest("hex") };
}

export function hashApiSecret(secret: string) { return createHash("sha256").update(secret).digest("hex"); }
export function verifyApiSecret(secret: string, expected: string) {
  const actualBuffer = Buffer.from(hashApiSecret(secret), "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export async function authenticate(request: Request): Promise<{ identity?: ApiIdentity; response?: Response }> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-api-key");
  if (token?.startsWith("ciap_live_")) {
    const match = /^ciap_live_([a-f0-9]{8})_([a-f0-9]{64})$/.exec(token);
    if (!match) return { response: error("INVALID_API_KEY", "The API key is invalid.", 401) };
    const key = await prisma.apiKey.findUnique({ where: { prefix: match[1] }, include: { user: { select: { role: true } } } });
    if (!key || key.revokedAt || (key.expiresAt && key.expiresAt <= new Date()) || !verifyApiSecret(match[2], key.hash)) return { response: error("INVALID_API_KEY", "The API key is invalid, expired, or revoked.", 401) };
    await prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
    const now = Date.now(); const slot = rateCounters.get(key.id);
    if (!slot || slot.resetAt <= now) rateCounters.set(key.id, { count: 1, resetAt: now + 60_000 });
    else if (slot.count >= 60) return { response: new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded. Try again shortly." } }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": String(Math.ceil((slot.resetAt - now) / 1000)) } }) };
    else slot.count += 1;
    return { identity: { id: key.createdBy, role: key.user.role, scopes: key.scopes, keyId: key.id } };
  }
  const cookieStore = await cookies();
  const session = cookieStore.get("ciap_session")?.value;
  if (session) {
    try {
      const { payload } = await jwtVerify(session, new TextEncoder().encode(getEnv().JWT_SECRET));
      if (typeof payload.sub === "string" && (payload.role === "ADMIN" || payload.role === "STUDENT")) return { identity: { id: payload.sub, role: payload.role, scopes: payload.role === "ADMIN" ? [...API_SCOPES] : ["chat:write", "kb:read", "tickets:write", "tickets:read"] } };
    } catch { /* invalid web session is treated as unauthenticated */ }
  }
  return { response: error("UNAUTHENTICATED", "Provide a valid API key or sign in.", 401) };
}

export async function withApiAuth<T extends (request: Request, identity: ApiIdentity) => Promise<Response>>(request: Request, scope: ApiScope, handler: T, adminOnly = false) {
  const auth = await requireApi(request, scope, adminOnly);
  if (auth.response) return auth.response;
  return handler(request, auth.identity!);
}

export async function requireApi(request: Request, scope: ApiScope, adminOnly = false) {
  const result = await authenticate(request);
  if (result.response) return result;
  if (!result.identity!.scopes.includes(scope)) return { response: error("INSUFFICIENT_SCOPE", `The ${scope} scope is required.`, 403) };
  if (adminOnly && result.identity!.role !== "ADMIN") return { response: error("ADMIN_REQUIRED", "Administrator access is required.", 403) };
  return result;
}
