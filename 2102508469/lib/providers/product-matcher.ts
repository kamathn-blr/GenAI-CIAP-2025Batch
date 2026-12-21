import {
  computeVerifiedDiscount,
  sanitizeAndValidateOffers,
} from "@/lib/providers/price-validator";
import type {
  CategorySlug,
  NormalizedProduct,
  ProductIdentifiers,
  RetailerOffer,
  VariantAttributes,
} from "@/lib/types/product";

const KNOWN_BRANDS = [
  "apple",
  "samsung",
  "oneplus",
  "xiaomi",
  "redmi",
  "poco",
  "realme",
  "vivo",
  "oppo",
  "iqoo",
  "nothing",
  "google",
  "motorola",
  "lenovo",
  "hp",
  "dell",
  "asus",
  "acer",
  "msi",
  "lg",
  "sony",
  "bose",
  "sennheiser",
  "jbl",
  "anker",
  "soundcore",
  "boat",
  "marshall",
  "canon",
  "nikon",
  "fujifilm",
  "dyson",
  "philips",
  "garmin",
  "amazfit",
  "benq",
];

const TIER_TOKENS = [
  "pro max",
  "ultra",
  "pro+",
  "pro",
  "plus",
  "air",
  "mini",
  "lite",
  "fe",
  "neo",
  "se",
  "studio",
  "max",
];

const ACCESSORY_KEYWORDS =
  /\b(case|back cover|flip cover|silicone cover|tempered glass|screen guard|screen protector|charger|adapter|charging cable|usb cable|skin|sleeve|pouch|ear tips|earpads|strap|watch band|mount|stand|tripod|keyboard cover)\b/i;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "new",
  "latest",
  "india",
  "indian",
  "edition",
  "series",
  "inch",
  "inches",
  "smartphone",
  "mobile",
  "phone",
  "laptop",
  "headphones",
  "wireless",
  "bluetooth",
  "5g",
  "4g",
  "wifi",
]);

export function isAccessoryTitle(title: string): boolean {
  return ACCESSORY_KEYWORDS.test(title);
}

export function inferCategoryFromText(text: string): CategorySlug {
  const t = text.toLowerCase();
  if (
    /\b(iphone|galaxy s|galaxy a|galaxy m|oneplus \d|pixel \d|redmi|poco|iqoo|realme|smartphone|5g phone|mobile phone)\b/.test(
      t
    )
  ) {
    return "smartphones";
  }
  if (
    /\b(macbook|thinkpad|ideapad|vivobook|zenbook|pavilion|inspiron|xps|rog|legion|omen|loq|laptop|notebook|chromebook)\b/.test(
      t
    )
  ) {
    return "laptops";
  }
  if (
    /\b(headphone|earbud|earphone|airpods|wh-1000|quietcomfort|momentum|anc|tws|over-ear|in-ear)\b/.test(
      t
    )
  ) {
    return "headphones";
  }
  if (/\b(ipad|galaxy tab|tablet|kindle)\b/.test(t)) return "tablets";
  if (/\b(watch|smartwatch|garmin|amazfit|fitbit)\b/.test(t))
    return "smartwatches";
  if (/\b(monitor|ultrawide|oled monitor|display \d+hz)\b/.test(t))
    return "monitors";
  if (/\b(camera|mirrorless|dslr|alpha a7|eos r|gopro)\b/.test(t))
    return "cameras";
  if (
    /\b(oled tv|qled tv|smart tv|air purifier|espresso|vacuum|washing machine)\b/.test(
      t
    )
  )
    return "appliances";
  return "general";
}

export function extractBrand(title: string, explicitBrand?: string): string {
  if (explicitBrand && explicitBrand.trim()) return explicitBrand.trim();
  const lower = title.toLowerCase();
  for (const brand of KNOWN_BRANDS) {
    const regex = new RegExp(`\\b${brand}\\b`, "i");
    if (regex.test(lower)) {
      return brand.charAt(0).toUpperCase() + brand.slice(1);
    }
  }
  const firstWord = title.trim().split(/\s+/)[0] || "Unknown";
  return firstWord;
}

export function extractVariantAttributes(
  title: string,
  specs: Record<string, string> = {}
): VariantAttributes {
  const combined = `${title} ${Object.values(specs).join(" ")}`.toLowerCase();

  let ram: string | undefined;
  let storage: string | undefined;

  const comboMatch = combined.match(
    /\b(\d{1,2})\s*gb\s*(?:ram\s*)?[\/+|,-]\s*(\d{2,4}\s*(?:gb|tb))\b/
  );
  if (comboMatch) {
    ram = `${comboMatch[1]}gb`;
    storage = comboMatch[2].replace(/\s+/g, "");
  } else {
    const ramMatch = combined.match(
      /\b(\d{1,2})\s*gb\s*(?:unified\s*memory|lpddr\w*|ddr\w*|ram)\b/
    );
    if (ramMatch) ram = `${ramMatch[1]}gb`;

    const storageMatches = Array.from(
      combined.matchAll(/\b(64|128|256|512|1024)\s*gb|\b(1|2|4)\s*tb\b/g)
    );
    for (const m of storageMatches) {
      const val = (m[0] || "").replace(/\s+/g, "");
      if (val && val !== ram) {
        storage = val;
        break;
      }
    }
  }

  const screenMatch = combined.match(
    /\b(\d{1,2}(?:\.\d{1,2})?)\s*(?:"|inch|inches)\b/
  );
  const screenSize = screenMatch ? `${screenMatch[1]}inch` : undefined;

  const colorMatch = combined.match(
    /\b(black|white|silver|gold|blue|green|titanium|graphite|starlight|midnight|obsidian|grey|gray|purple|pink|red|beige|ultramarine|teal|sapphire)\b/
  );
  const color = colorMatch ? colorMatch[1] : undefined;

  const gpuMatch = combined.match(
    /\b(rtx\s*\d{4}|gtx\s*\d{4}|rx\s*\d{4}[a-z]*|radeon\s*\w+|arc\s*graphics)\b/i
  );
  const gpu = gpuMatch ? gpuMatch[1].replace(/\s+/g, "").toLowerCase() : undefined;

  const genMatch = combined.match(
    /\b(iphone\s*\d{1,2}|galaxy\s*s\d{2}|m[1-5](?:\s*pro|\s*max)?|1[2-5]th\s*gen|core\s*ultra\s*[579]|ryzen\s*[579]\s*\d{4}\w*|snapdragon\s*\d\s*gen\s*\d)\b/i
  );
  const generation = genMatch
    ? genMatch[1].replace(/\s+/g, "").toLowerCase()
    : undefined;

  const matchedTiers: string[] = [];
  for (const tier of TIER_TOKENS) {
    const escaped = tier.replace("+", "\\+");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(combined)) {
      matchedTiers.push(tier);
    }
  }
  const edition = matchedTiers.length > 0 ? matchedTiers[0] : undefined;

  return { ram, storage, screenSize, color, edition, gpu, generation };
}

export function isRefurbishedTitle(title: string): boolean {
  return /\b(refurbished|renewed|pre-owned|used|open box)\b/i.test(title);
}

export function buildVariantSignature(v: VariantAttributes): string {
  const parts: string[] = [];
  if (v.generation) parts.push(`gen:${v.generation}`);
  if (v.ram) parts.push(`ram:${v.ram}`);
  if (v.storage) parts.push(`storage:${v.storage}`);
  if (v.gpu) parts.push(`gpu:${v.gpu}`);
  if (v.screenSize) parts.push(`screen:${v.screenSize}`);
  if (v.edition) parts.push(`edition:${v.edition}`);
  if (v.color) parts.push(`color:${v.color}`);
  return parts.join("|") || "base";
}

export function extractModelToken(title: string, brand: string): string {
  let clean = title.toLowerCase();
  if (brand) {
    clean = clean.replace(new RegExp(`\\b${brand.toLowerCase()}\\b`, "g"), " ");
  }
  clean = clean
    .replace(/\b\d+\s*(gb|tb|mah|hz|w|inch|inches)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.split(" ").slice(0, 5).join(" ");
}

function tokenizeTitle(title: string): Set<string> {
  const tokens = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface MatchEvaluation {
  matched: boolean;
  confidence: number;
  uncertainMatch: boolean;
  reason: string;
}

function hasIdentifiersOverlap(
  a: ProductIdentifiers,
  b: ProductIdentifiers
): string | null {
  const pairs: [keyof ProductIdentifiers, string][] = [
    ["gtin", "GTIN"],
    ["ean", "EAN"],
    ["upc", "UPC"],
    ["asin", "ASIN"],
    ["fsn", "FSN"],
    ["mpn", "MPN"],
    ["googleProductId", "Google Product ID"],
  ];
  for (const [key, label] of pairs) {
    const valA = a[key]?.trim().toLowerCase();
    const valB = b[key]?.trim().toLowerCase();
    if (valA && valB && valA === valB) {
      return label;
    }
  }
  return null;
}

/**
 * Strict variant-aware matcher:
 * - Never mixes demo and live records
 * - Never matches an accessory (case, cover, charger) with a main device
 * - Never merges conflicting storage (128GB vs 256GB), RAM (8GB vs 16GB),
 *   GPU (RTX 4050 vs RTX 4060), generation (M3 vs M4 / S24 vs S25), tier (Pro vs Air),
 *   or explicitly conflicting purchasable color variants.
 */
export function evaluateProductMatch(
  a: NormalizedProduct,
  b: NormalizedProduct,
  options?: { strictColor?: boolean }
): MatchEvaluation {
  const strictColor = options?.strictColor ?? true;

  if (a.isDemo !== b.isDemo) {
    return {
      matched: false,
      confidence: 0,
      uncertainMatch: false,
      reason: "Demo and live products cannot be merged",
    };
  }

  if (isAccessoryTitle(a.name) !== isAccessoryTitle(b.name)) {
    return {
      matched: false,
      confidence: 0.05,
      uncertainMatch: false,
      reason: "Accessory listing cannot match main product",
    };
  }

  if (isRefurbishedTitle(a.name) !== isRefurbishedTitle(b.name)) {
    return {
      matched: false,
      confidence: 0.1,
      uncertainMatch: false,
      reason: "Refurbished/used listing cannot match brand-new variant",
    };
  }

  if (
    a.variantAttributes.storage &&
    b.variantAttributes.storage &&
    a.variantAttributes.storage !== b.variantAttributes.storage
  ) {
    return {
      matched: false,
      confidence: 0.1,
      uncertainMatch: false,
      reason: `Storage variant mismatch (${a.variantAttributes.storage} vs ${b.variantAttributes.storage})`,
    };
  }

  if (
    a.variantAttributes.ram &&
    b.variantAttributes.ram &&
    a.variantAttributes.ram !== b.variantAttributes.ram
  ) {
    return {
      matched: false,
      confidence: 0.1,
      uncertainMatch: false,
      reason: `RAM variant mismatch (${a.variantAttributes.ram} vs ${b.variantAttributes.ram})`,
    };
  }

  if (
    a.variantAttributes.gpu &&
    b.variantAttributes.gpu &&
    a.variantAttributes.gpu !== b.variantAttributes.gpu
  ) {
    return {
      matched: false,
      confidence: 0.1,
      uncertainMatch: false,
      reason: `GPU variant mismatch (${a.variantAttributes.gpu} vs ${b.variantAttributes.gpu})`,
    };
  }

  if (
    a.variantAttributes.generation &&
    b.variantAttributes.generation &&
    a.variantAttributes.generation !== b.variantAttributes.generation
  ) {
    return {
      matched: false,
      confidence: 0.1,
      uncertainMatch: false,
      reason: `Generation mismatch (${a.variantAttributes.generation} vs ${b.variantAttributes.generation})`,
    };
  }

  if (
    a.variantAttributes.screenSize &&
    b.variantAttributes.screenSize &&
    a.variantAttributes.screenSize !== b.variantAttributes.screenSize
  ) {
    return {
      matched: false,
      confidence: 0.15,
      uncertainMatch: false,
      reason: `Screen size mismatch (${a.variantAttributes.screenSize} vs ${b.variantAttributes.screenSize})`,
    };
  }

  if (
    (a.variantAttributes.edition ?? "") !== (b.variantAttributes.edition ?? "")
  ) {
    return {
      matched: false,
      confidence: 0.2,
      uncertainMatch: false,
      reason: `Edition mismatch (${a.variantAttributes.edition || "standard"} vs ${b.variantAttributes.edition || "standard"})`,
    };
  }

  if (
    strictColor &&
    a.variantAttributes.color &&
    b.variantAttributes.color &&
    a.variantAttributes.color !== b.variantAttributes.color
  ) {
    return {
      matched: false,
      confidence: 0.25,
      uncertainMatch: false,
      reason: `Color variant mismatch (${a.variantAttributes.color} vs ${b.variantAttributes.color})`,
    };
  }

  const idMatch = hasIdentifiersOverlap(a.identifiers, b.identifiers);
  if (idMatch) {
    return {
      matched: true,
      confidence: 0.98,
      uncertainMatch: false,
      reason: `Matched by ${idMatch}`,
    };
  }

  if (
    a.brand !== "Unknown" &&
    b.brand !== "Unknown" &&
    a.brand.toLowerCase() !== b.brand.toLowerCase()
  ) {
    return {
      matched: false,
      confidence: 0.05,
      uncertainMatch: false,
      reason: `Brand mismatch (${a.brand} vs ${b.brand})`,
    };
  }

  const titleSim = jaccardSimilarity(
    tokenizeTitle(a.name),
    tokenizeTitle(b.name)
  );
  const modelSim = jaccardSimilarity(
    tokenizeTitle(a.model),
    tokenizeTitle(b.model)
  );

  let specBonus = 0;
  if (
    a.variantAttributes.storage &&
    b.variantAttributes.storage &&
    a.variantAttributes.storage === b.variantAttributes.storage
  ) {
    specBonus += 0.1;
  }
  if (
    a.variantAttributes.ram &&
    b.variantAttributes.ram &&
    a.variantAttributes.ram === b.variantAttributes.ram
  ) {
    specBonus += 0.08;
  }
  if (
    a.variantAttributes.gpu &&
    b.variantAttributes.gpu &&
    a.variantAttributes.gpu === b.variantAttributes.gpu
  ) {
    specBonus += 0.08;
  }

  const confidence = Math.min(
    0.95,
    Number((titleSim * 0.65 + modelSim * 0.25 + specBonus).toFixed(3))
  );

  if (confidence >= 0.78) {
    return {
      matched: true,
      confidence,
      uncertainMatch: false,
      reason: `High title/model/variant similarity (${confidence})`,
    };
  }

  if (confidence >= 0.62) {
    return {
      matched: true,
      confidence,
      uncertainMatch: true,
      reason: `Moderate similarity (${confidence}) — flagged as uncertain match`,
    };
  }

  return {
    matched: false,
    confidence,
    uncertainMatch: false,
    reason: `Insufficient similarity (${confidence})`,
  };
}

export function recomputeProductAggregates(
  product: NormalizedProduct
): NormalizedProduct {
  const { verifiedOffers, unverifiedOffers } = sanitizeAndValidateOffers(
    product.offers,
    product.currency || "INR"
  );

  const rankedVerified = [...verifiedOffers].sort((a, b) => {
    const aCost = a.estimatedTotal ?? a.currentPrice ?? Number.MAX_SAFE_INTEGER;
    const bCost = b.estimatedTotal ?? b.currentPrice ?? Number.MAX_SAFE_INTEGER;
    return aCost - bCost;
  });

  // Fallback to non-outlier unverified only for display metadata if zero verified offers exist,
  // but never crown an outlier as bestPrice!
  const bestOffer = rankedVerified[0] ?? null;
  const bestPrice = bestOffer?.currentPrice ?? null;
  const bestOriginalPrice = bestOffer?.originalPrice ?? null;
  const bestDiscountPercent =
    computeVerifiedDiscount(
      bestPrice,
      bestOriginalPrice,
      Boolean(bestOffer && bestOffer.currency === product.currency)
    ) ?? bestOffer?.discountPercent ?? null;

  const allDisplayOffers = [...rankedVerified, ...unverifiedOffers];
  const distinctRetailers = new Set(
    rankedVerified.map((o) => o.retailerSlug.toLowerCase())
  );

  const sourceProviders = Array.from(
    new Set(allDisplayOffers.map((o) => o.sourceProvider))
  );

  return {
    ...product,
    offers: allDisplayOffers,
    bestPrice,
    bestOriginalPrice,
    bestDiscountPercent,
    lowestPriceRetailer: bestOffer?.retailerName ?? null,
    sellerCount: distinctRetailers.size || rankedVerified.length,
    sourceProviders:
      sourceProviders.length > 0 ? sourceProviders : product.sourceProviders,
    uncertainMatch: allDisplayOffers.some((o) => o.uncertainMatch),
  };
}

export function mergeNormalizedProducts(
  candidates: NormalizedProduct[]
): NormalizedProduct[] {
  const merged: NormalizedProduct[] = [];

  for (const candidate of candidates) {
    let matchedTargetIndex = -1;
    let bestEval: MatchEvaluation | null = null;

    for (let i = 0; i < merged.length; i++) {
      const evaluation = evaluateProductMatch(merged[i], candidate);
      if (evaluation.matched) {
        if (!bestEval || evaluation.confidence > bestEval.confidence) {
          bestEval = evaluation;
          matchedTargetIndex = i;
        }
      }
    }

    if (matchedTargetIndex === -1 || !bestEval) {
      merged.push(recomputeProductAggregates(candidate));
      continue;
    }

    const existing = merged[matchedTargetIndex];
    const seenOfferKeys = new Set(
      existing.offers.map(
        (o) => `${o.sourceProvider}:${o.retailerSlug}:${o.listingIdentifier}`
      )
    );

    const newOffers: RetailerOffer[] = candidate.offers
      .filter(
        (o) =>
          !seenOfferKeys.has(
            `${o.sourceProvider}:${o.retailerSlug}:${o.listingIdentifier}`
          )
      )
      .map((o) => ({
        ...o,
        matchConfidence: Math.min(o.matchConfidence, bestEval!.confidence),
        uncertainMatch: o.uncertainMatch || bestEval!.uncertainMatch,
      }));

    merged[matchedTargetIndex] = recomputeProductAggregates({
      ...existing,
      description:
        existing.description.length >= candidate.description.length
          ? existing.description
          : candidate.description,
      imageUrl: existing.imageUrl || candidate.imageUrl,
      galleryUrls: Array.from(
        new Set([...existing.galleryUrls, ...candidate.galleryUrls])
      ),
      identifiers: {
        ...candidate.identifiers,
        ...existing.identifiers,
      },
      specifications: {
        ...candidate.specifications,
        ...existing.specifications,
      },
      highlights:
        existing.highlights.length >= candidate.highlights.length
          ? existing.highlights
          : candidate.highlights,
      rating: existing.rating ?? candidate.rating,
      reviewCount: Math.max(existing.reviewCount, candidate.reviewCount),
      offers: [...existing.offers, ...newOffers],
      lastUpdatedAt:
        existing.lastUpdatedAt > candidate.lastUpdatedAt
          ? existing.lastUpdatedAt
          : candidate.lastUpdatedAt,
    });
  }

  return merged;
}
