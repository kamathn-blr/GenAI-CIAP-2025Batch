import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const { id } = await params; const key = await prisma.apiKey.findFirst({ where: { id, createdBy: auth.identity!.id } });
  if (!key) return error("NOT_FOUND", "API key not found.", 404);
  await prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date() } }); return json({ id, revoked: true });
}
