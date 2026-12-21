import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json, parsePage } from "@/lib/http";
import { faqQuerySchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireApi(request, "kb:read"); if (auth.response) return auth.response;
  const url = new URL(request.url); const parsed = faqQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return error("VALIDATION_ERROR", "Invalid search or pagination parameters.", 400, parsed.error.issues);
  const { q, category, page, limit } = parsed.data; const { skip } = parsePage(url);
  const where = { published: true, ...(category ? { category: { equals: category, mode: "insensitive" as const } } : {}), ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { content: { contains: q, mode: "insensitive" as const } }, { tags: { has: q.toLowerCase() } }] } : {}) };
  const [data, total] = await Promise.all([prisma.knowledgeBaseEntry.findMany({ where, orderBy: { title: "asc" }, skip, take: limit, select: { id: true, title: true, content: true, category: true, tags: true, updatedAt: true } }), prisma.knowledgeBaseEntry.count({ where })]);
  return json(data, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
}
