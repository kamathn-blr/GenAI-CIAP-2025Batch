import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { API_SCOPES, createApiKey, requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";

const createSchema = z.object({ name: z.string().trim().min(2).max(80), scopes: z.array(z.enum(API_SCOPES)).min(1).max(API_SCOPES.length), expiresAt: z.string().datetime().optional() });
export async function GET(request: Request) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const keys = await prisma.apiKey.findMany({ where: { createdBy: auth.identity!.id }, select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true, expiresAt: true, revokedAt: true }, orderBy: { createdAt: "desc" } }); return json(keys);
}
export async function POST(request: Request) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  let input; try { input = createSchema.parse(await request.json()); } catch (cause) { return error("VALIDATION_ERROR", "Invalid API key details.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  const generated = createApiKey(); const record = await prisma.apiKey.create({ data: { name: input.name, prefix: generated.prefix, hash: generated.hash, scopes: input.scopes, createdBy: auth.identity!.id, expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined } });
  return json({ id: record.id, name: record.name, key: generated.key, prefix: generated.prefix, scopes: record.scopes, warning: "Copy this key now. It will not be shown again." }, 201);
}
