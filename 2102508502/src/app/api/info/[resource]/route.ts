import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { error, json } from "@/lib/http";

const querySchema = z.object({ q: z.string().max(200).optional(), category: z.string().max(80).optional() });
export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (resource === "departments") return json(await prisma.department.findMany({ include: { programs: true }, orderBy: { name: "asc" } }));
  if (resource === "programs") return json(await prisma.program.findMany({ include: { department: true }, orderBy: { name: "asc" } }));
  if (resource === "calendar") return json(await prisma.calendarEvent.findMany({ orderBy: { startsAt: "asc" } }));
  if (resource === "contacts") return json(await prisma.contact.findMany({ orderBy: { office: "asc" } }));
  if (resource === "faqs") {
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return error("VALIDATION_ERROR", "Invalid information search.", 400, parsed.error.issues);
    const { q, category } = parsed.data;
    const entries = await prisma.knowledgeBaseEntry.findMany({ where: { published: true, ...(category ? { category: { equals: category, mode: "insensitive" as const } } : {}), ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { content: { contains: q, mode: "insensitive" as const } }] } : {}) }, orderBy: { title: "asc" }, take: 100 });
    return json(entries);
  }
  return error("NOT_FOUND", "Information resource not found.", 404);
}
