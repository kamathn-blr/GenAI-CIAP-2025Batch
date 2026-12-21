import "server-only";
import type { MarksEntry } from "@/lib/marksValidation";

// ── Config ──────────────────────────────────────────────────────────────────

function getLlmConfig(): { apiKey: string; model: string; apiUrl: string; providerName: string } {
  const apiKey = process.env.LLM_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || process.env.GROQ_MODEL?.trim();
  const baseUrl =
    process.env.LLM_BASE_URL?.trim().replace(/\/+$/, "") || "https://api.groq.com/openai/v1";
  const apiUrl = `${baseUrl}/chat/completions`;
  const providerName = "AI provider";

  if (!apiKey) throw new Error("Missing LLM_API_KEY environment variable.");
  if (!model) throw new Error("Missing LLM_MODEL environment variable.");

  return { apiKey, model, apiUrl, providerName };
}

// ── Token / character limits ─────────────────────────────────────────────────

const MAX_NOTES_CHARS = 10_000; // ~2,500 tokens — leaves ~5,500 tokens for prompt+output
const MAX_RESPONSE_TOKENS = 2_500;

// ── Types ────────────────────────────────────────────────────────────────────

export interface TopicItem {
  topic: string;
  importance: number;
}

export interface PaperConfig {
  totalMarks: number;
  difficulty: "easy" | "medium" | "hard" | string;
  distribution?: MarksEntry[];
  mcqCount?: number;
  shortCount?: number;
  longCount?: number;
}

export interface PaperQuestion {
  text: string;
  marks: number;
  type: "mcq" | "short" | "long";
  options?: string[];
  answer: string;
}

export interface PaperSection {
  title: string;
  questions: PaperQuestion[];
}

export interface GeneratedPaper {
  sections: PaperSection[];
}

export interface AnalyzeAndGenerateResult {
  topics: TopicItem[];
  paper: GeneratedPaper;
  /** Set to a user-facing notice if notes were condensed. */
  condensedNotice: string | null;
}

// ── Notes condensing ──────────────────────────────────────────────────────────

function condenseSingleBlock(trimmed: string, maxChars: number): string {
  const lines = trimmed.split(/\r?\n/);

  const scored = lines.map((line) => {
    const l = line.trim();
    if (!l) return { line, score: 0 };

    let score = 1;
    if (/^#{1,4}\s/.test(l) || (/^[A-Z][A-Z\s:]{5,40}$/.test(l))) score += 10;
    if (/^[-*•→]\s/.test(l) || /^\d+[.)]\s/.test(l)) score += 6;
    if (/^[^:=]{2,30}[:=]\s/.test(l)) score += 8;
    if (/[∫Σπλφθ=]/.test(l) || /[A-Z][a-z]+\d/.test(l)) score += 7;
    if (l.length > 60) score += 2;
    return { line: l, score };
  });

  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const kept = new Set<string>();
  let total = 0;
  for (const { line, score } of sorted) {
    if (score === 0) continue;
    if (total + line.length + 1 > maxChars) continue;
    kept.add(line);
    total += line.length + 1;
  }

  return lines
    .map((l) => l.trim())
    .filter((l) => l && kept.has(l))
    .join("\n")
    .slice(0, maxChars);
}

/**
 * Returns `{ text, condensed }` where condensed=true means the notes were shortened.
 * If notes contain multiple `=== filename ===` sections, allocates budget fairly across files.
 */
function condenseNotes(notes: string): { text: string; condensed: boolean } {
  const trimmed = notes.trim();
  if (!trimmed) throw new Error("Notes cannot be empty.");
  if (trimmed.length <= MAX_NOTES_CHARS) return { text: trimmed, condensed: false };

  const sectionRegex = /(?=== [^\n]+ ===)/g;
  const parts = trimmed.split(sectionRegex).filter((p) => p.trim().length > 0);

  if (parts.length > 1) {
    const perFileBudget = Math.max(400, Math.floor(MAX_NOTES_CHARS / parts.length));
    const condensedParts = parts.map((part) =>
      part.length <= perFileBudget ? part.trim() : condenseSingleBlock(part.trim(), perFileBudget)
    );
    return {
      text: condensedParts.join("\n\n").slice(0, MAX_NOTES_CHARS),
      condensed: true,
    };
  }

  return { text: condenseSingleBlock(trimmed, MAX_NOTES_CHARS), condensed: true };
}

// ── LLM call with retry ───────────────────────────────────────────────────────

async function callLlmJson<T>(
  systemPrompt: string,
  userPrompt: string,
  attempt = 1
): Promise<T> {
  const { apiKey, model, apiUrl, providerName } = getLlmConfig();

  const estimatedInputTokens = Math.ceil((systemPrompt.length + userPrompt.length) / 4);
  console.log(
    `[PaperGen] ${providerName} call — model: ${model}, ` +
    `estimated input tokens: ~${estimatedInputTokens}, ` +
    `max_tokens: ${MAX_RESPONSE_TOKENS}`
  );

  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: MAX_RESPONSE_TOKENS,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error";
    throw new Error(`Failed to reach ${providerName}: ${message}`);
  }

  // 429 Rate limit — auto-retry once after delay
  if (response.status === 429) {
    const retryAfterRaw = response.headers.get("retry-after");
    const retryAfterSec = retryAfterRaw ? parseInt(retryAfterRaw, 10) : 10;
    if (attempt === 1 && retryAfterSec <= 30) {
      console.log(`[PaperGen] ${providerName} 429 — retrying in ${retryAfterSec}s`);
      await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
      return callLlmJson<T>(systemPrompt, userPrompt, 2);
    }
    throw new Error(
      `Too many requests to ${providerName}. ` +
      `Please wait a minute and try again, or shorten your notes.`
    );
  }

  // 413 Request entity too large
  if (response.status === 413) {
    throw new Error(
      `Your notes are too long even after condensing. ` +
      `Please shorten them or paste only the key sections.`
    );
  }

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const errBody = await response.json();
      // Groq wraps the error in .error.message
      detail = errBody?.error?.message || errBody?.message || detail;
    } catch {
      // ignore non-JSON
    }

    // Surface 400/422 token-limit errors from the provider as friendly messages
    if (
      response.status === 400 &&
      /token/i.test(detail)
    ) {
      throw new Error(
        `Too many tokens for the ${providerName} model. ` +
        `Please shorten your notes and try again.`
      );
    }

    throw new Error(`${providerName} error (${response.status}): ${detail}`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Received invalid JSON from ${providerName}.`);
  }

  const content = (data as { choices?: Array<{ message?: { content?: string } }> })
    ?.choices?.[0]?.message?.content;

  if (!content || typeof content !== "string") {
    throw new Error(`${providerName} returned an empty completion.`);
  }

  try {
    return JSON.parse(content) as T;
  } catch {
    throw new Error(`${providerName} returned malformed JSON in the completion.`);
  }
}

// ── Validation helpers ────────────────────────────────────────────────────────

function parseTopics(raw: unknown): TopicItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { topic: string; importance: number } =>
        Boolean(item) &&
        typeof (item as TopicItem).topic === "string" &&
        typeof (item as TopicItem).importance === "number"
    )
    .map((item) => ({
      topic: item.topic.trim(),
      importance: Math.min(10, Math.max(1, Math.round(item.importance))),
    }))
    .filter((item) => item.topic.length > 0);
}

function parseSections(raw: unknown): PaperSection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (sec): sec is { title: string; questions: unknown[] } =>
        Boolean(sec) &&
        typeof (sec as PaperSection).title === "string" &&
        Array.isArray((sec as PaperSection).questions)
    )
    .map((sec) => ({
      title: sec.title.trim(),
      questions: (sec.questions as unknown[])
        .filter(
          (q): q is PaperQuestion =>
            Boolean(q) &&
            typeof (q as PaperQuestion).text === "string" &&
            typeof (q as PaperQuestion).marks === "number" &&
            typeof (q as PaperQuestion).type === "string" &&
            typeof (q as PaperQuestion).answer === "string"
        )
        .map((q) => {
          const normalizedType =
            q.type === "mcq" || q.type === "short" || q.type === "long" ? q.type : "short";
          return {
            text: q.text.trim(),
            marks: q.marks,
            type: normalizedType,
            ...(normalizedType === "mcq" && Array.isArray(q.options)
              ? { options: q.options.map(String) }
              : {}),
            answer: q.answer.trim(),
          };
        }),
    }));
}

// ── Public API ────────────────────────────────────────────────────────────────

function verifyPaperDistribution(
  sections: PaperSection[],
  distribution: MarksEntry[],
  totalMarks: number
): { ok: boolean; reason?: string } {
  const expected = new Map<number, number>();
  for (const d of distribution) {
    if (d.count > 0) expected.set(d.marks, d.count);
  }

  const actual = new Map<number, number>();
  let sum = 0;
  for (const sec of sections) {
    for (const q of sec.questions) {
      if (!expected.has(q.marks)) {
        return {
          ok: false,
          reason: `Unexpected ${q.marks}-mark question that was not requested.`,
        };
      }
      actual.set(q.marks, (actual.get(q.marks) ?? 0) + 1);
      sum += q.marks;
    }
  }

  if (sum !== totalMarks) {
    return { ok: false, reason: `Total marks was ${sum} instead of ${totalMarks}.` };
  }

  for (const [marks, count] of expected.entries()) {
    if ((actual.get(marks) ?? 0) !== count) {
      return {
        ok: false,
        reason: `Expected ${count} questions of ${marks} marks, got ${actual.get(marks) ?? 0}.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Single-call: condenses notes if needed, then asks the model for
 * BOTH topics and the full question paper in one JSON response.
 */
export async function analyzeAndGenerate(
  rawNotes: string,
  config: PaperConfig
): Promise<AnalyzeAndGenerateResult> {
  const { text: notes, condensed } = condenseNotes(rawNotes);

  const activeDist = (config.distribution ?? []).filter((d) => d.count > 0);
  const useDistribution = activeDist.length > 0;

  const distInstruction = useDistribution
    ? `Generate ${activeDist
        .map((d) => `EXACTLY ${d.count} questions worth ${d.marks} ${d.marks === 1 ? "mark" : "marks"} each`)
        .join(" and ")}. Total must be ${config.totalMarks} marks. Each question object must include a 'marks' field.`
    : `Generate ${config.mcqCount ?? 0} MCQ, ${config.shortCount ?? 0} short answer, and ${config.longCount ?? 0} long answer questions totaling ${config.totalMarks} marks.`;

  const sectionInstruction = useDistribution
    ? `Group the paper into sections by marks (${activeDist
        .map((d, i) => `Section ${String.fromCharCode(65 + i)}: ${d.marks}-mark questions`)
        .join(", ")}). Decide question type by marks: 1-2 marks = "mcq" or "short", 3-4 marks = "short", 5+ marks = "long".`
    : "Group questions into logical sections.";

  const systemPrompt = [
    "You are an expert academic curriculum analyst and exam paper setter.",
    "In ONE response, return both a list of important topics found in the notes,",
    "and a complete structured student question paper.",
    "Return ONLY valid JSON matching this exact shape:",
    '{"topics":[{"topic":"string","importance":number}],"sections":[{"title":"string","questions":[{"text":"string","marks":number,"type":"mcq"|"short"|"long","options":["string"],"answer":"string"}]}]}',
    "Rules:",
    "• importance is an integer 1-10.",
    "• Include 'options' (exactly 4 choices) ONLY for 'mcq' type questions. Omit 'options' for 'short' and 'long' questions.",
    `• ${distInstruction}`,
    `• ${sectionInstruction}`,
    "• Preserve formulas and equations exactly. Write math in LaTeX using $...$. Include formula-based and numerical questions where the notes contain formulas.",
    config.totalMarks > 50
      ? "• Keep answers very brief (1-2 lines) for the answer key to stay compact."
      : "• Keep answers concise. For MCQ, 'answer' is the correct option text.",
    "• Be concise. Do not add commentary outside the JSON.",
  ].join(" ");

  const userPrompt = [
    "Paper Configuration:",
    `- Total Marks: ${config.totalMarks}`,
    `- Difficulty: ${config.difficulty}`,
    useDistribution
      ? `- Distribution: ${activeDist.map((d) => `${d.count} x ${d.marks} marks`).join(", ")}`
      : `- MCQ: ${config.mcqCount ?? 0}, Short: ${config.shortCount ?? 0}, Long: ${config.longCount ?? 0}`,
    "",
    "Study Notes:",
    notes,
  ].join("\n");

  let result = await callLlmJson<{ topics?: unknown; sections?: unknown }>(
    systemPrompt,
    userPrompt
  );

  let topics = parseTopics(result?.topics);
  let sections = parseSections(result?.sections);

  if (useDistribution) {
    const check = verifyPaperDistribution(sections, activeDist, config.totalMarks);
    if (!check.ok) {
      // Retry once with correction message
      const retryPrompt = `${userPrompt}\n\nCORRECTION REQUIRED: Your previous output failed verification (${check.reason}). ${distInstruction}`;
      result = await callLlmJson<{ topics?: unknown; sections?: unknown }>(
        systemPrompt,
        retryPrompt
      );
      topics = parseTopics(result?.topics);
      sections = parseSections(result?.sections);

      const secondCheck = verifyPaperDistribution(sections, activeDist, config.totalMarks);
      if (!secondCheck.ok) {
        throw new Error(
          `Could not match the exact marks distribution (${secondCheck.reason}). Please try generating again.`
        );
      }
    }
  }

  if (sections.length === 0) {
    throw new Error("The model returned no question sections. Please try again.");
  }

  return {
    topics,
    paper: { sections },
    condensedNotice: condensed
      ? "Your notes were long, so we used the most important parts."
      : null,
  };
}

/**
 * Stand-alone topic analysis (for /api/v1/analyze endpoint).
 * Re-uses the same notes condensing and single call.
 */
export async function analyzeNotes(rawNotes: string): Promise<TopicItem[]> {
  const { text: notes } = condenseNotes(rawNotes);

  const systemPrompt = [
    "You are an expert academic curriculum analyst.",
    "Extract the most important topics from the provided study notes.",
    "Return ONLY valid JSON matching this exact shape:",
    '{"topics":[{"topic":"string","importance":number}]}',
    "importance is an integer 1-10.",
  ].join(" ");

  const result = await callLlmJson<{ topics?: unknown }>(
    systemPrompt,
    `Analyze these notes and list key topics:\n\n${notes}`
  );

  return parseTopics(result?.topics);
}

// Keep backward-compatible export so v1/analyze route compiles unchanged
export type { PaperConfig as PaperConfigType };
