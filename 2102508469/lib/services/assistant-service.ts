import "server-only";
import { GoogleGenAI } from "@google/genai";
import { isGeminiConfigured } from "@/lib/config/env";
import { compareProducts } from "@/lib/services/comparison-service";
import { searchProductsCatalog } from "@/lib/services/product-service";
import type { NormalizedProduct } from "@/lib/types/product";
import { formatPrice, sanitizeError } from "@/lib/utils";

export interface ShoppingIntent {
  searchQuery: string;
  maxBudgetInr?: number;
  minBudgetInr?: number;
  category?: string;
  brandPreference?: string;
  useCase?: string;
  isComparisonRequest: boolean;
  isTimingQuestion: boolean;
}

export interface AssistantRecommendation {
  product: NormalizedProduct;
  reason: string;
  fitScore: number;
}

export interface AssistantResponsePayload {
  reply: string;
  mode: "gemini" | "deterministic_fallback";
  intent: ShoppingIntent;
  recommendations: AssistantRecommendation[];
  dataMode: "live" | "mixed" | "demo" | "unconfigured";
  provenanceNote: string;
  warnings: string[];
}

export interface LLMProvider {
  readonly name: string;
  generateShoppingAdvice(prompt: string): Promise<string>;
}

class GeminiLLMProvider implements LLMProvider {
  readonly name = "gemini-3.8-flash";

  async generateShoppingAdvice(prompt: string): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
      });
      return response.text?.trim() || "";
    } catch {
      const fallback = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: prompt,
      });
      return fallback.text?.trim() || "";
    }
  }
}

export function extractShoppingIntent(message: string): ShoppingIntent {
  const lower = message.toLowerCase();

  // Budget extraction (supports "under ₹25,000", "below 80k", "around 50000", "1 lakh")
  let maxBudgetInr: number | undefined;
  const kMatch = lower.match(
    /(?:under|below|within|budget|max|upto|up to|around)\s*₹?\s*(\d{1,3})\s*k\b/
  );
  const lakhMatch = lower.match(
    /(?:under|below|within|budget|max|upto|up to)\s*₹?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lac)\b/
  );
  const numMatch = lower.match(
    /(?:under|below|within|budget|max|upto|up to|around)\s*₹?\s*([\d,]{4,7})\b/
  );

  if (kMatch) maxBudgetInr = Number.parseInt(kMatch[1], 10) * 1000;
  else if (lakhMatch) maxBudgetInr = Math.round(Number.parseFloat(lakhMatch[1]) * 100000);
  else if (numMatch) maxBudgetInr = Number.parseInt(numMatch[1].replace(/,/g, ""), 10);

  let category: string | undefined;
  if (/\b(smartphone|phone|mobile|5g|iphone|android)\b/.test(lower)) category = "smartphones";
  else if (/\b(laptop|macbook|notebook|ultrabook|coding|programming|machine learning|ml)\b/.test(lower))
    category = "laptops";
  else if (/\b(headphone|earbud|earphone|anc|audio|headset)\b/.test(lower))
    category = "headphones";
  else if (/\b(monitor|display|screen)\b/.test(lower)) category = "monitors";
  else if (/\b(watch|smartwatch)\b/.test(lower)) category = "smartwatches";
  else if (/\b(tablet|ipad)\b/.test(lower)) category = "tablets";

  const brands = [
    "apple",
    "samsung",
    "oneplus",
    "nothing",
    "lenovo",
    "asus",
    "hp",
    "dell",
    "sony",
    "soundcore",
    "bose",
    "lg",
  ];
  const brandPreference = brands.find((b) => new RegExp(`\\b${b}\\b`, "i").test(lower));

  const useCases: string[] = [];
  if (/\b(programming|coding|developer|software)\b/.test(lower)) useCases.push("programming");
  if (/\b(machine learning|ml|ai|deep learning|cuda|pytorch)\b/.test(lower))
    useCases.push("machine learning");
  if (/\b(gaming|game|fps|esports)\b/.test(lower)) useCases.push("gaming");
  if (/\b(study|studying|student|lectures|reading)\b/.test(lower)) useCases.push("studying");
  if (/\b(camera|photography|video|vlog)\b/.test(lower)) useCases.push("photography");

  const isComparisonRequest = /\b(compare|vs|versus|difference|which one|better)\b/.test(lower);
  const isTimingQuestion = /\b(good time to buy|wait|price drop|worth buying now)\b/.test(lower);

  // Build focused search query for provider retrieval
  const queryParts: string[] = [];
  if (brandPreference) queryParts.push(brandPreference);
  if (category === "smartphones") queryParts.push("smartphone");
  else if (category === "laptops") queryParts.push("laptop");
  else if (category === "headphones") queryParts.push("headphones");
  else if (category === "monitors") queryParts.push("monitor");

  // If user named specific models (e.g. "OnePlus 13R", "MacBook Air M3"), keep full clean query
  const cleanedRaw = message
    .replace(/suggest|find me|recommend|best|good|for|under|below|within|₹|rs\.?|inr/gi, " ")
    .replace(/\b\d{1,3}k\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const searchQuery =
    queryParts.length > 0 && cleanedRaw.split(" ").length > 5
      ? queryParts.join(" ")
      : cleanedRaw || category || "smartphone";

  return {
    searchQuery,
    maxBudgetInr,
    category,
    brandPreference,
    useCase: useCases.join(", ") || undefined,
    isComparisonRequest,
    isTimingQuestion,
  };
}

function rankProductsForIntent(
  products: NormalizedProduct[],
  intent: ShoppingIntent
): AssistantRecommendation[] {
  const scored = products
    .filter((p) => {
      if (intent.maxBudgetInr && p.bestPrice !== null) {
        return p.bestPrice <= intent.maxBudgetInr * 1.05; // allow 5% stretch notice
      }
      return true;
    })
    .map((product) => {
      let score = 50;
      const reasons: string[] = [];

      if (intent.maxBudgetInr && product.bestPrice !== null) {
        if (product.bestPrice <= intent.maxBudgetInr) {
          score += 20;
          reasons.push(`Within your ${formatPrice(intent.maxBudgetInr)} budget`);
        } else {
          score -= 10;
          reasons.push(`Slightly above ${formatPrice(intent.maxBudgetInr)}`);
        }
      }

      if (product.rating) {
        score += product.rating * 5;
        reasons.push(`${product.rating}★ rating`);
      }

      if ((product.bestDiscountPercent ?? 0) >= 10) {
        score += 8;
        reasons.push(`${product.bestDiscountPercent}% verified discount`);
      }

      const specText = `${product.name} ${product.description} ${Object.values(
        product.specifications
      ).join(" ")}`.toLowerCase();

      if (intent.useCase?.includes("machine learning")) {
        if (/\b(rtx|nvidia|gpu|cuda|m3|m4|16\s*gb|32\s*gb)\b/.test(specText)) {
          score += 22;
          reasons.push("Strong compute/RAM for ML workloads");
        }
      }
      if (intent.useCase?.includes("programming")) {
        if (/\b(16\s*gb|m3|ryzen 7|core ultra|ssd)\b/.test(specText)) {
          score += 15;
          reasons.push("16GB+ memory & fast processor suited for programming");
        }
      }
      if (intent.useCase?.includes("studying")) {
        if (/\b(anc|noise cancell|30 hour|40 hour|battery)\b/.test(specText)) {
          score += 18;
          reasons.push("Long battery & ANC ideal for focused studying");
        }
      }
      if (intent.useCase?.includes("gaming")) {
        if (/\b(rtx|144hz|165hz|3\.5mm|wired|aux|snapdragon 8)\b/.test(specText)) {
          score += 15;
          reasons.push("Low-latency / high-refresh hardware for gaming");
        }
      }

      return {
        product,
        fitScore: Math.min(99, Math.round(score)),
        reason: reasons.slice(0, 3).join(" · ") || "Best available match from catalog",
      };
    });

  scored.sort((a, b) => b.fitScore - a.fitScore);
  return scored.slice(0, 4);
}

function buildDeterministicReply(
  intent: ShoppingIntent,
  recommendations: AssistantRecommendation[],
  dataMode: string,
  reasonNote = "`GEMINI_API_KEY` is not configured — using rule-based matching grounded in catalog data."
): string {
  if (recommendations.length === 0) {
    return [
      `**Mode:** Deterministic Recommendation Engine (${reasonNote})`,
      ``,
      `No matching products were found${
        intent.maxBudgetInr ? ` under ${formatPrice(intent.maxBudgetInr)}` : ""
      } for "${intent.searchQuery}". Try broadening your budget or search query.`,
    ].join("\n");
  }

  const lines: string[] = [
    `**Mode:** Deterministic Recommendation Engine (${reasonNote} All recommendations below come directly from ${
      dataMode === "live" || dataMode === "mixed"
        ? "verified live/cached marketplace provider data"
        : "currently available provider results"
    }).`,
    "",
    `### Retrieved Product Facts & Ranked Matches`,
  ];

  recommendations.forEach((rec, idx) => {
    const p = rec.product;
    lines.push(
      `${idx + 1}. **${p.name}** — **${formatPrice(p.bestPrice, p.currency)}**${
        p.lowestPriceRetailer ? ` at ${p.lowestPriceRetailer}` : ""
      }${p.bestDiscountPercent ? ` (${p.bestDiscountPercent}% off)` : ""}`
    );
    lines.push(`   - *Evaluation:* ${rec.reason} (Fit score: ${rec.fitScore}/100)`);
  });

  if (recommendations.length >= 2) {
    const comparison = compareProducts(recommendations.map((r) => r.product));
    if (comparison.bestValueIndex !== null) {
      const winner = comparison.products[comparison.bestValueIndex];
      lines.push(
        "",
        `### Value Verdict`,
        `**${winner.name}** ranks highest for overall price-to-specification value based on verified price, rating, and category specifications.`
      );
    }
  }

  return lines.join("\n");
}

export async function runBuyingAssistant(params: {
  message: string;
  productIds?: string[];
}): Promise<AssistantResponsePayload> {
  const intent = extractShoppingIntent(params.message);

  // 1. Retrieve grounded products from catalog/live providers
  let searchResult = await searchProductsCatalog({
    query: intent.searchQuery,
    category: intent.category,
    maxPrice: intent.maxBudgetInr ? Math.round(intent.maxBudgetInr * 1.1) : undefined,
    sort: "relevance",
    limit: 12,
  });

  // Broaden search if strict query returned empty
  if (searchResult.products.length === 0 && intent.category) {
    searchResult = await searchProductsCatalog({
      query: "",
      category: intent.category,
      sort: "rating",
      limit: 12,
    });
  }

  const ranked = rankProductsForIntent(searchResult.products, intent);
  const warnings = [...searchResult.warnings];
  const provenanceNote =
    searchResult.activeProviders.length > 0
      ? `Facts retrieved from live providers (${searchResult.activeProviders.join(", ")}).`
      : "No live marketplace providers are configured. Add SERPAPI_API_KEY in .env.local to retrieve real listings.";

  if (!isGeminiConfigured()) {
    return {
      reply: buildDeterministicReply(intent, ranked, searchResult.dataMode),
      mode: "deterministic_fallback",
      intent,
      recommendations: ranked,
      dataMode: searchResult.dataMode,
      provenanceNote,
      warnings,
    };
  }

  // 2. Grounded Gemini LLM synthesis
  try {
    const llm: LLMProvider = new GeminiLLMProvider();
    const groundedContext = ranked.map((r) => ({
      id: r.product.id,
      name: r.product.name,
      brand: r.product.brand,
      bestPriceINR: r.product.bestPrice,
      originalPriceINR: r.product.bestOriginalPrice,
      discountPercent: r.product.bestDiscountPercent,
      lowestPriceRetailer: r.product.lowestPriceRetailer,
      rating: r.product.rating,
      reviewCount: r.product.reviewCount,
      specifications: r.product.specifications,
      offers: r.product.offers.map((o) => ({
        retailer: o.retailerName,
        priceINR: o.currentPrice,
        availability: o.availability,
        url: o.productUrl,
        priceStatus: o.priceStatus,
      })),
    }));

    const prompt = `You are PriceWise AI, an objective Indian e-commerce buying assistant.
STRICT GROUNDING RULES:
- ONLY cite prices, retailers, discounts, ratings, and specifications present in RETRIEVED_PRODUCTS JSON below.
- NEVER invent prices, specs, availability, or retailer links. If a spec or price is missing, explicitly say it is unavailable.
- Clearly separate two sections in Markdown:
  1. "### Verified Facts from Catalog" (exact retrieved prices in ₹, retailers, and specs)
  2. "### Buying Recommendation & Trade-offs" (your analytical evaluation tailored to the user's budget and use-case)
- Data provenance: ${provenanceNote}

USER REQUEST: ${params.message}
EXTRACTED INTENT: ${JSON.stringify(intent)}
RETRIEVED_PRODUCTS:
${JSON.stringify(groundedContext, null, 2)}
`;

    const aiReply = await llm.generateShoppingAdvice(prompt);
    if (!aiReply) {
      throw new Error("Empty response from Gemini API");
    }

    return {
      reply: aiReply,
      mode: "gemini",
      intent,
      recommendations: ranked,
      dataMode: searchResult.dataMode,
      provenanceNote,
      warnings,
    };
  } catch (err) {
    const errMsg = sanitizeError(err);
    warnings.push(`Gemini API error (${errMsg}); switched to deterministic fallback.`);
    return {
      reply: buildDeterministicReply(
        intent,
        ranked,
        searchResult.dataMode,
        `Gemini API unavailable (${errMsg}); switched to deterministic fallback.`
      ),
      mode: "deterministic_fallback",
      intent,
      recommendations: ranked,
      dataMode: searchResult.dataMode,
      provenanceNote,
      warnings,
    };
  }
}
