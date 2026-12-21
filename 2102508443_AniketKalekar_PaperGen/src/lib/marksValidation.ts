export const AVAILABLE_MARKS = [1, 2, 3, 4, 5, 7, 10] as const;
export const TOTAL_MARKS_PRESETS = [20, 30, 50, 80, 100] as const;
export const MAX_COUNT_PER_MARK = 50;
export const MAX_TOTAL_QUESTIONS = 60;

export interface MarksEntry {
  marks: number;
  count: number;
}

export function calcAllocated(distribution: MarksEntry[]): number {
  return distribution.reduce(
    (sum, item) => sum + (Number(item.marks) || 0) * (Number(item.count) || 0),
    0
  );
}

export function canIncrement(
  distribution: MarksEntry[],
  marksValue: number,
  totalMarks: number
): boolean {
  const remaining = totalMarks - calcAllocated(distribution);
  return remaining >= marksValue;
}

export function validateDistribution(
  distribution: MarksEntry[],
  totalMarks: number
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!Number.isFinite(totalMarks) || totalMarks < 10 || totalMarks > 200) {
    errors.push("Total marks must be between 10 and 200.");
  }

  if (!Array.isArray(distribution)) {
    return { valid: false, errors: ["Distribution must be an array."] };
  }

  const seenMarks = new Set<number>();
  let totalQuestions = 0;
  for (const item of distribution) {
    if (!Number.isInteger(item.marks) || item.marks <= 0) {
      errors.push(`Marks value (${item.marks}) must be a positive integer.`);
    } else if (!(AVAILABLE_MARKS as readonly number[]).includes(item.marks)) {
      errors.push(
        `Marks value ${item.marks} is not allowed. Allowed values: ${AVAILABLE_MARKS.join(", ")}.`
      );
    }

    if (seenMarks.has(item.marks)) {
      errors.push(`Duplicate marks entry for ${item.marks}-mark questions.`);
    } else {
      seenMarks.add(item.marks);
    }

    if (!Number.isInteger(item.count) || item.count < 0) {
      errors.push(`Question count for ${item.marks}-mark questions must be a non-negative integer.`);
    } else if (item.count > MAX_COUNT_PER_MARK) {
      errors.push(
        `Question count for ${item.marks}-mark questions cannot exceed ${MAX_COUNT_PER_MARK}.`
      );
    }

    if (item.count > 0 && item.marks > totalMarks) {
      errors.push(`${item.marks}-mark questions exceed total marks (${totalMarks}).`);
    }
    totalQuestions += item.count > 0 ? item.count : 0;
  }

  if (totalQuestions > MAX_TOTAL_QUESTIONS) {
    errors.push(`Total questions (${totalQuestions}) cannot exceed ${MAX_TOTAL_QUESTIONS}.`);
  }

  if (totalQuestions === 0) {
    errors.push("At least one question is required.");
  }

  const allocated = calcAllocated(distribution);
  if (allocated !== totalMarks) {
    errors.push(
      `Marks distribution adds up to ${allocated} but total marks is ${totalMarks}.`
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Fills remaining marks using AVAILABLE_MARKS (greedy then backtracking).
 * Returns a new distribution array, or null if exact fill is impossible.
 */
export function autoFill(
  distribution: MarksEntry[],
  totalMarks: number
): MarksEntry[] | null {
  const map = new Map<number, number>();
  for (const m of AVAILABLE_MARKS) {
    map.set(m, 0);
  }
  for (const item of distribution) {
    if (item.count > 0) {
      map.set(item.marks, (map.get(item.marks) ?? 0) + item.count);
    }
  }

  const allocated = calcAllocated(distribution);
  const remaining = totalMarks - allocated;
  if (remaining === 0) {
    return Array.from(map.entries())
      .filter(([, count]) => count > 0)
      .map(([marks, count]) => ({ marks, count }));
  }
  if (remaining < 0) return null;

  const descMarks = [...AVAILABLE_MARKS]
    .filter((m) => m <= remaining)
    .sort((a, b) => b - a);

  const added = new Map<number, number>();

  function solve(rem: number): boolean {
    if (rem === 0) return true;
    for (const m of descMarks) {
      if (m <= rem) {
        added.set(m, (added.get(m) ?? 0) + 1);
        if (solve(rem - m)) return true;
        added.set(m, (added.get(m) ?? 1) - 1);
      }
    }
    return false;
  }

  if (!solve(remaining)) return null;

  for (const [m, c] of added.entries()) {
    if (c > 0) {
      map.set(m, (map.get(m) ?? 0) + c);
    }
  }

  return AVAILABLE_MARKS.map((m) => ({ marks: m, count: map.get(m) ?? 0 })).filter(
    (item) => item.count > 0
  );
}

/**
 * Returns a sensible default distribution that sums exactly to totalMarks.
 */
export function suggestDistribution(totalMarks: number): MarksEntry[] {
  const presets: Record<number, MarksEntry[]> = {
    20: [
      { marks: 2, count: 5 },
      { marks: 5, count: 2 },
    ],
    30: [
      { marks: 3, count: 5 },
      { marks: 5, count: 3 },
    ],
    50: [
      { marks: 3, count: 5 },
      { marks: 5, count: 5 },
      { marks: 10, count: 1 },
    ],
    80: [
      { marks: 2, count: 5 },
      { marks: 5, count: 8 },
      { marks: 10, count: 3 },
    ],
    100: [
      { marks: 2, count: 5 },
      { marks: 5, count: 10 },
      { marks: 10, count: 4 },
    ],
  };

  if (presets[totalMarks]) {
    return presets[totalMarks];
  }

  return autoFill([], totalMarks) ?? [];
}

export function formatDistributionSummary(distribution?: MarksEntry[]): string {
  if (!distribution || distribution.length === 0) return "";
  return distribution
    .filter((d) => d.count > 0)
    .map((d) => `${d.count} × ${d.marks}`)
    .join(" + ");
}
