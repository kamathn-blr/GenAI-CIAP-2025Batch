import { error, json } from "@/lib/http";
import { searchKnowledge } from "@/lib/knowledge";
import { answerQuestion } from "@/lib/gemini";
import { enforceRateLimit } from "@/lib/abuse";
import { chatRequestSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "public-chat", 30); if (limited) return limited;
  const raw = await request.text(); if (raw.length > 10_240) return error("PAYLOAD_TOO_LARGE", "Chat request must be under 10 KB.", 413);
  let input; try { input = chatRequestSchema.parse(JSON.parse(raw)); } catch (cause) { return error("VALIDATION_ERROR", "Provide a valid question and conversation history.", 400, cause instanceof Error ? cause.message : undefined); }
  try {
    const entries = await searchKnowledge(input.question);
    if (!entries.length) return json({ answer: "I could not find that information in the university knowledge base. Please raise a support ticket so the team can help.", sources: [] });
    const answer = await answerQuestion(input.question, entries.map((entry) => `[${entry.id}] ${entry.title}\n${entry.content}`).join("\n\n"), input.history);
    return json({ answer, sources: entries.map(({ id, title, category }) => ({ id, title, category })) });
  } catch { return error("AI_UPSTREAM_ERROR", "The assistant is temporarily unavailable. Please try again shortly.", 502); }
}
