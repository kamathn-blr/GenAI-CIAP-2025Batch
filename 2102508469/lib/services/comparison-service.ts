import type {
  CategorySlug,
  NormalizedProduct,
  ProductComparisonResult,
  SpecComparisonRow,
} from "@/lib/types/product";

interface SpecFieldTemplate {
  key: string;
  label: string;
  direction?: "higher" | "lower" | "none";
  aliases?: string[];
}

const CATEGORY_SPEC_TEMPLATES: Record<CategorySlug, SpecFieldTemplate[]> = {
  smartphones: [
    { key: "Display", label: "Display", direction: "none", aliases: ["screen"] },
    { key: "Processor", label: "Processor", direction: "none", aliases: ["chipset", "cpu", "soc"] },
    { key: "RAM", label: "RAM", direction: "higher", aliases: ["memory"] },
    { key: "Storage", label: "Storage", direction: "higher", aliases: ["internal storage", "rom"] },
    { key: "Battery", label: "Battery", direction: "higher", aliases: ["battery capacity"] },
    { key: "Camera", label: "Camera", direction: "none", aliases: ["rear camera"] },
    { key: "OS", label: "Operating System", direction: "none", aliases: ["operating system"] },
    { key: "Connectivity", label: "Connectivity", direction: "none", aliases: ["network"] },
  ],
  laptops: [
    { key: "Processor", label: "Processor", direction: "none", aliases: ["cpu"] },
    { key: "GPU", label: "GPU / Graphics", direction: "none", aliases: ["graphics"] },
    { key: "RAM", label: "RAM", direction: "higher", aliases: ["memory"] },
    { key: "Storage", label: "Storage", direction: "higher", aliases: ["ssd"] },
    { key: "Display", label: "Display", direction: "none", aliases: ["screen"] },
    { key: "Battery", label: "Battery", direction: "higher" },
    { key: "Weight", label: "Weight", direction: "lower" },
    { key: "OS", label: "Operating System", direction: "none", aliases: ["operating system"] },
  ],
  headphones: [
    { key: "Driver", label: "Driver", direction: "higher", aliases: ["driver size"] },
    { key: "Connectivity", label: "Connectivity", direction: "none", aliases: ["bluetooth"] },
    { key: "Battery", label: "Battery Life", direction: "higher", aliases: ["battery life", "playtime"] },
    { key: "Noise Cancellation", label: "Noise Cancellation", direction: "none", aliases: ["anc"] },
    { key: "Frequency Response", label: "Frequency Response", direction: "none" },
    { key: "Microphone", label: "Microphone", direction: "none", aliases: ["mic"] },
  ],
  monitors: [
    { key: "Display", label: "Panel & Resolution", direction: "none" },
    { key: "Refresh Rate", label: "Refresh Rate", direction: "higher" },
    { key: "Connectivity", label: "Ports & Connectivity", direction: "none" },
    { key: "Ergonomics", label: "Ergonomics", direction: "none" },
  ],
  tablets: [
    { key: "Display", label: "Display", direction: "none" },
    { key: "Processor", label: "Processor", direction: "none" },
    { key: "RAM", label: "RAM", direction: "higher" },
    { key: "Storage", label: "Storage", direction: "higher" },
    { key: "Battery", label: "Battery", direction: "higher" },
    { key: "OS", label: "Operating System", direction: "none" },
  ],
  smartwatches: [
    { key: "Display", label: "Display", direction: "none" },
    { key: "Battery", label: "Battery Life", direction: "higher" },
    { key: "Sensors", label: "Health Sensors", direction: "none" },
    { key: "Connectivity", label: "Connectivity", direction: "none" },
    { key: "Water Resistance", label: "Water Resistance", direction: "none" },
  ],
  cameras: [
    { key: "Sensor", label: "Sensor", direction: "none" },
    { key: "Resolution", label: "Megapixels", direction: "higher" },
    { key: "Video", label: "Video Recording", direction: "none" },
    { key: "Autofocus", label: "Autofocus", direction: "none" },
    { key: "Weight", label: "Weight", direction: "lower" },
  ],
  appliances: [
    { key: "Capacity", label: "Capacity / Size", direction: "none" },
    { key: "Power", label: "Power Consumption", direction: "lower" },
    { key: "Features", label: "Key Features", direction: "none" },
  ],
  general: [],
};

function findSpecValue(
  specs: Record<string, string>,
  template: SpecFieldTemplate
): string | null {
  if (specs[template.key]) return specs[template.key];
  const targets = [template.key, ...(template.aliases ?? [])].map((t) =>
    t.toLowerCase()
  );
  for (const [k, v] of Object.entries(specs)) {
    if (targets.includes(k.toLowerCase()) && v?.trim()) {
      return v.trim();
    }
  }
  return null;
}

function extractLeadingMetric(val: string | null): number | null {
  if (!val) return null;
  const tbMatch = val.match(/(\d+(?:\.\d+)?)\s*tb\b/i);
  if (tbMatch) return Number.parseFloat(tbMatch[1]) * 1024;
  const numMatch = val.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  return Number.parseFloat(numMatch[1]);
}

function findNumericWinner(
  values: (string | null)[],
  direction: "higher" | "lower" | "none"
): number | null {
  if (direction === "none") return null;
  const parsed = values.map((v) => extractLeadingMetric(v));
  const valid = parsed.filter((v): v is number => v !== null);
  if (valid.length < 2) return null;
  const allEqual = valid.every((v) => v === valid[0]);
  if (allEqual) return null;

  let bestIdx = -1;
  let bestVal = direction === "higher" ? -Infinity : Infinity;
  for (let i = 0; i < parsed.length; i++) {
    const val = parsed[i];
    if (val === null) continue;
    if (
      (direction === "higher" && val > bestVal) ||
      (direction === "lower" && val < bestVal)
    ) {
      bestVal = val;
      bestIdx = i;
    }
  }
  return bestIdx >= 0 ? bestIdx : null;
}

export function compareProducts(
  inputProducts: NormalizedProduct[]
): ProductComparisonResult {
  const products = inputProducts.slice(0, 4);
  const warnings: string[] = [];

  if (products.length === 0) {
    return {
      category: "general",
      categoryLabel: "General",
      products: [],
      rows: [],
      bestPriceIndex: null,
      bestRatingIndex: null,
      bestSpecsIndex: null,
      bestValueIndex: null,
      insights: [],
      warnings: ["Select at least 2 products to compare."],
    };
  }

  const distinctCategories = Array.from(new Set(products.map((p) => p.category)));
  const isMixedCategories = distinctCategories.length > 1;
  const category: CategorySlug = isMixedCategories ? "general" : products[0].category;

  if (isMixedCategories) {
    warnings.push(
      `Comparing products from different categories (${distinctCategories.join(
        ", "
      )}). Category-specific technical rows are omitted so unrelated specifications are not compared.`
    );
  }

  const rows: SpecComparisonRow[] = [];
  const templateFields = isMixedCategories
    ? []
    : CATEGORY_SPEC_TEMPLATES[category] ?? [];

  for (const field of templateFields) {
    const values = products.map((p) => findSpecValue(p.specifications, field));
    if (values.every((v) => v === null)) continue;

    const normalizedSet = new Set(
      values.filter(Boolean).map((v) => v!.toLowerCase().trim())
    );
    const hasDifference = normalizedSet.size > 1;
    const winnerIndex = findNumericWinner(values, field.direction ?? "none");

    rows.push({
      key: field.key,
      label: field.label,
      values,
      winnerIndex,
      hasDifference,
    });
  }

  // Append any extra shared specification keys if not already in template
  if (!isMixedCategories) {
    const coveredKeys = new Set(rows.map((r) => r.key.toLowerCase()));
    const extraKeys = new Set<string>();
    for (const p of products) {
      for (const k of Object.keys(p.specifications)) {
        if (!coveredKeys.has(k.toLowerCase())) extraKeys.add(k);
      }
    }
    for (const key of extraKeys) {
      const values = products.map((p) => p.specifications[key] ?? null);
      const presentCount = values.filter(Boolean).length;
      if (presentCount < 2) continue;
      const unique = new Set(values.filter(Boolean).map((v) => v!.toLowerCase()));
      rows.push({
        key,
        label: key,
        values,
        winnerIndex: null,
        hasDifference: unique.size > 1,
      });
    }
  }

  // Always include Warranty row if available on at least one product
  const warranties = products.map((p) => p.warranty ?? null);
  if (warranties.some(Boolean)) {
    rows.push({
      key: "warranty",
      label: "Warranty",
      values: warranties,
      winnerIndex: null,
      hasDifference: new Set(warranties.filter(Boolean)).size > 1,
    });
  }

  // Compute Best Price, Best Rating, Best Specs, Best Value
  let bestPriceIndex: number | null = null;
  let lowestPrice = Infinity;
  products.forEach((p, idx) => {
    if (p.bestPrice !== null && p.bestPrice < lowestPrice) {
      lowestPrice = p.bestPrice;
      bestPriceIndex = idx;
    }
  });

  let bestRatingIndex: number | null = null;
  let highestRating = -1;
  const ratedCount = products.filter((p) => p.rating !== null).length;
  if (ratedCount >= 2) {
    products.forEach((p, idx) => {
      if (p.rating !== null && p.rating > highestRating) {
        highestRating = p.rating;
        bestRatingIndex = idx;
      }
    });
  }

  const specWinCounts = products.map((_, idx) =>
    rows.reduce((acc, r) => (r.winnerIndex === idx ? acc + 1 : acc), 0)
  );
  const maxSpecWins = Math.max(...specWinCounts);
  const bestSpecsIndex =
    maxSpecWins > 0 ? specWinCounts.indexOf(maxSpecWins) : null;

  // Value score balances normalized price savings, rating, and spec wins
  let bestValueIndex: number | null = null;
  if (products.length >= 2 && lowestPrice < Infinity) {
    let bestScore = -1;
    products.forEach((p, idx) => {
      const priceFactor = p.bestPrice ? lowestPrice / p.bestPrice : 0;
      const ratingFactor = p.rating ? p.rating / 5 : 0.7;
      const specFactor = maxSpecWins > 0 ? specWinCounts[idx] / maxSpecWins : 0.5;
      const score = priceFactor * 0.45 + ratingFactor * 0.3 + specFactor * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestValueIndex = idx;
      }
    });
  }

  const insights = products.map((p, idx) => {
    const advantages: string[] = [];
    const disadvantages: string[] = [];

    if (idx === bestPriceIndex) advantages.push("Lowest verified price among compared items");
    if (idx === bestRatingIndex) advantages.push(`Highest user rating (${p.rating}★)`);
    if (idx === bestValueIndex) advantages.push("Strongest overall price-to-spec value");

    for (const row of rows) {
      if (row.winnerIndex === idx && row.values[idx]) {
        advantages.push(`Best ${row.label}: ${row.values[idx]}`);
      }
    }

    if (p.bestPrice !== null && lowestPrice < Infinity && p.bestPrice > lowestPrice * 1.15) {
      const diff = Math.round(((p.bestPrice - lowestPrice) / lowestPrice) * 100);
      disadvantages.push(`${diff}% more expensive than the lowest-priced option`);
    }
    if (p.sellerCount <= 1) {
      disadvantages.push("Limited to a single seller listing");
    }
    if (p.rating !== null && highestRating > 0 && p.rating < highestRating - 0.3) {
      disadvantages.push(`Lower user rating (${p.rating}★ vs ${highestRating}★)`);
    }
    if (advantages.length === 0 && p.highlights.length > 0) {
      advantages.push(p.highlights[0]);
    }

    return {
      productId: p.id,
      advantages: advantages.slice(0, 4),
      disadvantages: disadvantages.slice(0, 3),
    };
  });

  return {
    category,
    categoryLabel: category.charAt(0).toUpperCase() + category.slice(1),
    products,
    rows,
    bestPriceIndex,
    bestRatingIndex,
    bestSpecsIndex,
    bestValueIndex,
    insights,
    warnings,
  };
}
