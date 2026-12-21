import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  AVAILABLE_MARKS,
  autoFill,
  calcAllocated,
  canIncrement,
  suggestDistribution,
  validateDistribution,
} from "@/lib/marksValidation";
import { latexToReadableText } from "@/lib/latexToText";
import {
  MAX_FILES,
  MAX_TOTAL_BYTES,
  getExtension,
  isImageExtension,
  isSupportedExtension,
} from "@/lib/fileLimits";
import { createRawApiKey, hashApiKey } from "@/lib/apiKeyAuth";

vi.mock("server-only", () => ({}));

describe("marksValidation", () => {
  it("calculates allocated marks and canIncrement accurately", () => {
    const dist = [
      { marks: 3, count: 5 },
      { marks: 5, count: 3 },
    ];
    expect(calcAllocated(dist)).toBe(30);
    expect(canIncrement(dist, 5, 30)).toBe(false);
    expect(canIncrement(dist, 5, 35)).toBe(true);
  });

  it("validates distributions and rejects invalid/oversized configs", () => {
    expect(
      validateDistribution(
        [
          { marks: 3, count: 5 },
          { marks: 5, count: 3 },
        ],
        30
      ).valid
    ).toBe(true);

    // Disallowed mark value
    expect(validateDistribution([{ marks: 6, count: 5 }], 30).valid).toBe(false);
    // Zero marks
    expect(validateDistribution([{ marks: 0, count: 30 }], 30).valid).toBe(false);
    // Negative count
    expect(validateDistribution([{ marks: 5, count: -1 }], 30).valid).toBe(false);
    // Total mismatch
    expect(validateDistribution([{ marks: 5, count: 4 }], 30).valid).toBe(false);
    // Count > 50
    expect(validateDistribution([{ marks: 1, count: 51 }], 51).valid).toBe(false);
    // Total questions > 60
    expect(
      validateDistribution(
        [
          { marks: 1, count: 50 },
          { marks: 2, count: 15 },
        ],
        80
      ).valid
    ).toBe(false);
  });

  it("suggestDistribution produces valid distributions for 30, 50, 100", () => {
    for (const total of [30, 50, 100]) {
      const dist = suggestDistribution(total);
      expect(calcAllocated(dist)).toBe(total);
      expect(validateDistribution(dist, total).valid).toBe(true);
    }
  });

  it("autoFill fills remaining marks using AVAILABLE_MARKS", () => {
    const filled = autoFill([{ marks: 5, count: 2 }], 20);
    expect(filled).not.toBeNull();
    expect(calcAllocated(filled!)).toBe(20);
    expect(AVAILABLE_MARKS.length).toBeGreaterThan(0);
  });
});

describe("latexToReadableText", () => {
  it("converts fractions, roots, superscripts, subscripts, and Greek letters", () => {
    expect(latexToReadableText("$x^2 + y_1$")).toBe("x² + y₁");
    expect(latexToReadableText("$\\sqrt{x}$")).toBe("√x");
    expect(latexToReadableText("$$\\frac{a}{b}$$")).toBe("(a)/(b)");
    expect(latexToReadableText("$\\alpha + \\beta = \\pi$")).toBe("α + β = π");
  });
});

describe("fileLimits", () => {
  it("enforces 20 files and 50 MB limits", () => {
    expect(MAX_FILES).toBe(20);
    expect(MAX_TOTAL_BYTES).toBe(50 * 1024 * 1024);
  });

  it("identifies supported and image extensions", () => {
    expect(getExtension("notes.PDF")).toBe(".pdf");
    expect(isSupportedExtension(".pdf")).toBe(true);
    expect(isSupportedExtension(".pptx")).toBe(true);
    expect(isSupportedExtension(".zip")).toBe(false);
    expect(isImageExtension(".png")).toBe(true);
    expect(isImageExtension(".txt")).toBe(false);
  });
});

describe("apiKeyAuth helpers", () => {
  it("generates a raw key with prefix and deterministic SHA-256 hash", () => {
    const { rawKey, keyHash, keyPrefix } = createRawApiKey();
    expect(rawKey.length).toBeGreaterThan(16);
    expect(rawKey.startsWith(keyPrefix)).toBe(true);
    expect(hashApiKey(rawKey)).toBe(keyHash);
    expect(keyHash).toHaveLength(64);
  });
});

describe("analyzeAndGenerate with mocked LLM", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.LLM_API_KEY = "test-key";
    process.env.LLM_MODEL = "test-model";
    process.env.LLM_BASE_URL = "https://mock.llm.local/v1";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  function buildMockPaperPayload(dist: Array<{ marks: number; count: number }>) {
    const sections = dist.map((d, idx) => ({
      title: `Section ${String.fromCharCode(65 + idx)}`,
      questions: Array.from({ length: d.count }, (_, i) => ({
        text: `Question ${i + 1} (${d.marks}m)`,
        marks: d.marks,
        type: d.marks <= 2 ? "mcq" : d.marks <= 4 ? "short" : "long",
        ...(d.marks <= 2 ? { options: ["A", "B", "C", "D"] } : {}),
        answer: "Sample answer",
      })),
    }));
    return JSON.stringify({
      topics: [{ topic: "Thermodynamics", importance: 9 }],
      sections,
    });
  }

  it.each([30, 50, 100])(
    "assembles valid paper for %i marks distribution",
    async (totalMarks) => {
      const dist = suggestDistribution(totalMarks);
      const mockContent = buildMockPaperPayload(dist);

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{ message: { content: mockContent } }],
          }),
        })
      );

      const { analyzeAndGenerate } = await import("@/lib/grok");
      const result = await analyzeAndGenerate("Sample physics notes on heat.", {
        totalMarks,
        difficulty: "medium",
        distribution: dist,
      });

      const actualTotal = result.paper.sections
        .flatMap((s) => s.questions)
        .reduce((sum, q) => sum + q.marks, 0);
      expect(actualTotal).toBe(totalMarks);
      expect(result.topics[0].topic).toBe("Thermodynamics");
    }
  );

  it("retries once on wrong counts and throws if still mismatched", async () => {
    const wrongContent = buildMockPaperPayload([{ marks: 5, count: 2 }]); // 10 marks instead of 30
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: wrongContent } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { analyzeAndGenerate } = await import("@/lib/grok");
    await expect(
      analyzeAndGenerate("Sample notes.", {
        totalMarks: 30,
        difficulty: "medium",
        distribution: suggestDistribution(30),
      })
    ).rejects.toThrow(/Could not match the exact marks distribution/i);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws on malformed JSON from LLM", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: "{not valid json" } }],
        }),
      })
    );

    const { analyzeAndGenerate } = await import("@/lib/grok");
    await expect(
      analyzeAndGenerate("Sample notes.", {
        totalMarks: 30,
        difficulty: "medium",
        distribution: suggestDistribution(30),
      })
    ).rejects.toThrow(/malformed JSON/i);
  });
});
