import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "kb:read"); if (auth.response) return auth.response;
  const { id } = await params; const entry = await prisma.knowledgeBaseEntry.findFirst({ where: { id, published: true } });
  return entry ? json(entry) : error("NOT_FOUND", "Knowledge base entry not found.", 404);
}
