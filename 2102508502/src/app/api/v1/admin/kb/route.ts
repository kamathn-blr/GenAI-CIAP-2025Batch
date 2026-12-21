import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { generateFaqs } from "@/lib/gemini";
import { error, json } from "@/lib/http";

const schema = z.object({ title: z.string().trim().min(4).max(200).optional(), content: z.string().trim().min(10).max(12000).optional(), category: z.string().trim().min(2).max(80).optional(), policyText: z.string().trim().min(20).max(10000).optional() });
export async function GET(request: Request) {
  const auth = await requireApi(request, "kb:read", true); if (auth.response) return auth.response;
  return json(await prisma.knowledgeBaseEntry.findMany({ orderBy: { updatedAt: "desc" } }));
}
export async function POST(request: Request) {
  const auth = await requireApi(request, "kb:read", true); if (auth.response) return auth.response;
  let input; try { input = schema.parse(await request.json()); } catch (cause) { return error("VALIDATION_ERROR", "Invalid knowledge base content.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  if (input.policyText) {
    try { const faqs = await generateFaqs(input.policyText); const entries = await prisma.$transaction(faqs.map((faq) => prisma.knowledgeBaseEntry.create({ data: { title: faq.question, content: faq.answer, category: faq.category, tags: [faq.category.toLowerCase()] } }))); return json({ entries }, 201); }
    catch { return error("AI_UPSTREAM_ERROR", "FAQ generation is temporarily unavailable.", 502); }
  }
  if (!input.title || !input.content || !input.category) return error("VALIDATION_ERROR", "title, content and category are required.", 400);
  return json(await prisma.knowledgeBaseEntry.create({ data: { title: input.title, content: input.content, category: input.category } }), 201);
}
