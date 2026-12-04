import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { draftReply } from "@/lib/gemini";
import { error, json } from "@/lib/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "tickets:write"); if (auth.response) return auth.response;
  if (auth.identity!.role !== "ADMIN") return error("ADMIN_REQUIRED", "Only administrators can draft ticket replies.", 403);
  const { id } = await params; const ticket = await prisma.ticket.findUnique({ where: { id } }); if (!ticket) return error("NOT_FOUND", "Ticket not found.", 404);
  try { return json({ draft: await draftReply(ticket.subject, ticket.description, ticket.summary ?? "") }); }
  catch { return error("AI_UPSTREAM_ERROR", "Reply drafting is temporarily unavailable.", 502); }
}
