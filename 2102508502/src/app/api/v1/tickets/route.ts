import { z } from "zod";
import { TicketCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json, parsePage } from "@/lib/http";
import { triageTicket } from "@/lib/gemini";
import { dispatchWebhook } from "@/lib/webhooks";
import { ticketCreateSchema, ticketListQuerySchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireApi(request, "tickets:write"); if (auth.response) return auth.response;
  const raw = await request.text(); if (raw.length > 5120) return error("PAYLOAD_TOO_LARGE", "Ticket request must be under 5 KB.", 413);
  let input; try { input = ticketCreateSchema.parse(JSON.parse(raw)); } catch (cause) { return error("VALIDATION_ERROR", "Invalid ticket fields.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  const fallbackCategory = input.category ?? TicketCategory.GENERAL;
  const ticket = await prisma.ticket.create({ data: { ...input, category: fallbackCategory, userId: auth.identity!.id, aiTriageStatus: "PENDING" } });
  try {
    const triage = await triageTicket(ticket.subject, ticket.description);
    await prisma.ticket.update({ where: { id: ticket.id }, data: { ...triage, aiTriageStatus: "SUCCEEDED" } });
  } catch {
    await prisma.ticket.update({ where: { id: ticket.id }, data: { aiTriageStatus: "FAILED", summary: ticket.subject } });
  }
  const data = await prisma.ticket.findUnique({ where: { id: ticket.id }, include: { user: { select: { id: true, name: true, email: true } } } });
  await dispatchWebhook("ticket.created", data);
  if (data?.aiTriageStatus === "SUCCEEDED") await dispatchWebhook("ticket.triaged", data);
  return json(data, 201);
}

export async function GET(request: Request) {
  const auth = await requireApi(request, "tickets:read"); if (auth.response) return auth.response;
  const url = new URL(request.url); const parsed = ticketListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return error("VALIDATION_ERROR", "Invalid ticket filters or pagination.", 400, parsed.error.issues);
  const { page, limit } = parsed.data; const { skip } = parsePage(url); const { status, category } = parsed.data;
  const where = { ...(auth.identity!.role === "ADMIN" ? {} : { userId: auth.identity!.id }), ...(status ? { status } : {}), ...(category ? { category } : {}) };
  const [data, total] = await Promise.all([prisma.ticket.findMany({ where, include: { user: { select: { id: true, name: true, email: true } }, assignee: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, skip, take: limit }), prisma.ticket.count({ where })]);
  return json(data, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
}
