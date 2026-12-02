import "server-only";
import {
  analyzeNotes,
  analyzeAndGenerate,
  type PaperConfig,
  type TopicItem,
} from "@/lib/grok";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { validateDistribution, type MarksEntry } from "@/lib/marksValidation";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function validateNotes(rawNotes: unknown): string {
  if (typeof rawNotes !== "string" || !rawNotes.trim()) {
    throw new ValidationError("Field 'notes' is required and must be a non-empty string.");
  }
  return rawNotes.trim();
}

export function validatePaperConfig(rawConfig: unknown): PaperConfig {
  const cfg = (rawConfig && typeof rawConfig === "object" ? rawConfig : {}) as Record<
    string,
    unknown
  >;

  const totalMarks = Number(cfg.totalMarks ?? 50);
  if (!Number.isFinite(totalMarks) || totalMarks < 10 || totalMarks > 200) {
    throw new ValidationError("Field 'config.totalMarks' must be a number between 10 and 200.");
  }

  const difficulty =
    cfg.difficulty === "easy" || cfg.difficulty === "medium" || cfg.difficulty === "hard"
      ? cfg.difficulty
      : "medium";

  if (Array.isArray(cfg.distribution)) {
    const distribution: MarksEntry[] = cfg.distribution.map((item) => {
      const entry = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        marks: Number(entry.marks),
        count: Number(entry.count),
      };
    });

    const check = validateDistribution(distribution, totalMarks);
    if (!check.valid) {
      throw new ValidationError(check.errors[0] || "Invalid marks distribution.");
    }

    return {
      totalMarks,
      difficulty,
      distribution: distribution.filter((d) => d.count > 0),
    };
  }

  // Legacy fallback: mcqCount / shortCount / longCount
  const mcqCount = Number(cfg.mcqCount ?? 0);
  const shortCount = Number(cfg.shortCount ?? 0);
  const longCount = Number(cfg.longCount ?? 0);

  if (
    !Number.isInteger(mcqCount) ||
    mcqCount < 0 ||
    !Number.isInteger(shortCount) ||
    shortCount < 0 ||
    !Number.isInteger(longCount) ||
    longCount < 0
  ) {
    throw new ValidationError(
      "Question counts ('mcqCount', 'shortCount', 'longCount') must be non-negative integers."
    );
  }

  if (mcqCount + shortCount + longCount === 0) {
    throw new ValidationError(
      "At least one question is required (distribution or mcqCount + shortCount + longCount > 0)."
    );
  }

  return {
    totalMarks,
    difficulty,
    mcqCount,
    shortCount,
    longCount,
  };
}

export async function analyzeNotesService(notes: string): Promise<TopicItem[]> {
  return analyzeNotes(notes);
}

export async function createAndSavePaperService(
  notes: string,
  config: PaperConfig,
  customTitle?: string
): Promise<{ paper: ReturnType<typeof Object.assign>; condensedNotice: string | null }> {
  // Single LLM call: returns topics + paper together to minimise token usage
  const { topics, paper, condensedNotice } = await analyzeAndGenerate(notes, config);

  const firstTopic = topics[0]?.topic;
  const title =
    customTitle && customTitle.trim()
      ? customTitle.trim()
      : firstTopic
        ? `${firstTopic} — Question Paper`
        : "Generated Question Paper";

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pg_papers")
    .insert({
      title,
      notes_text: notes,
      topics,
      questions: paper.sections,
      config,
    })
    .select("id, title, topics, questions, config, created_at")
    .single();

  if (error || !data) {
    throw new Error(`Failed to save paper: ${error?.message ?? "Unknown error"}`);
  }

  await dispatchWebhookEvent("paper.generated", {
    id: data.id,
    title: data.title,
    config: data.config,
    created_at: data.created_at,
  });

  return { paper: data, condensedNotice };
}

export async function listPapersService() {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pg_papers")
    .select("id, title, topics, questions, config, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(`Failed to load papers: ${error.message}`);
  }

  return data ?? [];
}

export async function getPaperByIdService(id: string) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pg_papers")
    .select("id, title, topics, questions, config, created_at")
    .eq("id", id)
    .single();

  if (error || !data) {
    return null;
  }

  return data;
}

export async function deletePaperByIdService(id: string): Promise<boolean> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pg_papers")
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  if (error || !data) {
    return false;
  }

  await dispatchWebhookEvent("paper.deleted", { id });

  return true;
}
