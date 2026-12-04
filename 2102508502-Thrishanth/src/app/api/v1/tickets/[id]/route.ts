import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";
import { dispatchWebhook } from "@/lib/webhooks";

const updateSchema = z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(), assigneeId: z.string().nullable().optional(), response: z.string().max(5000).nullable().optional(), category: z.enum(["ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION", "GENERAL"]).optional(), priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional() }).refine((value) => Object.keys(value).length > 0);
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "tickets:read"); if (auth.response) return auth.response;
  const { id } = await params; const ticket = await prisma.ticket.findFirst({ where: { id, ...(auth.identity!.role === "ADMIN" ? {} : { userId: auth.identity!.id }) }, include: { user: { select: { id: true, name: true, email: true } }, assignee: { select: { id: true, name: true } } } });
  return ticket ? json(ticket) : error("NOT_FOUND", "Ticket not found.", 404);
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "tickets:write"); if (auth.response) return auth.response;
  if (auth.identity!.role !== "ADMIN") return error("ADMIN_REQUIRED", "Only administrators can update tickets.", 403);
  let body; try { body = updateSchema.parse(await request.json()); } catch (cause) { return error("VALIDATION_ERROR", "Invalid ticket update.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  const { id } = await params; const found = await prisma.ticket.findUnique({ where: { id } }); if (!found) return error("NOT_FOUND", "Ticket not found.", 404);
  const nextStatuses: Record<string, string[]> = { OPEN: ["IN_PROGRESS"], IN_PROGRESS: ["OPEN", "RESOLVED"], RESOLVED: ["IN_PROGRESS", "CLOSED"], CLOSED: [] };
  if (body.status && body.status !== found.status && !nextStatuses[found.status].includes(body.status)) return error("INVALID_STATUS_TRANSITION", `Cannot move a ${found.status} ticket to ${body.status}.`, 409);
  const ticket = await prisma.ticket.update({ where: { id }, data: body });
  await dispatchWebhook(ticket.status === "RESOLVED" ? "ticket.resolved" : "ticket.updated", ticket);
  return json(ticket);
}
