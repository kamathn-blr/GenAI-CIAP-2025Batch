import type { RetailerOffer } from "@/lib/types/product";
import { safeExternalUrl } from "@/lib/utils";

export interface OfferValidationResult {
  valid: boolean;
  reasons: string[];
  suspiciousOutlier: boolean;
}

const GENERIC_RETAILERS = new Set(["", "unknown", "n/a", "na", "store"]);

/**
 * Validates an individual retailer offer against strict price & provenance rules:
 * - Positive finite price
 * - Identified currency
 * - Identifiable retailer name
 * - Valid http/https product URL
 * - Valid fetch timestamp
 */
export function validateOfferRecord(
  offer: RetailerOffer,
  expectedCurrency = "INR"
): OfferValidationResult {
  const reasons: string[] = [];

  if (
    offer.currentPrice === null ||
    !Number.isFinite(offer.currentPrice) ||
    offer.currentPrice <= 0
  ) {
    reasons.push("Missing or non-positive price");
  }

  if (!offer.currency || !/^[A-Z]{3}$/.test(offer.currency)) {
    reasons.push("Missing or invalid currency code");
  } else if (expectedCurrency && offer.currency !== expectedCurrency) {
    reasons.push(`Currency mismatch (${offer.currency} vs ${expectedCurrency})`);
  }

  if (
    !offer.retailerName ||
    GENERIC_RETAILERS.has(offer.retailerName.trim().toLowerCase())
  ) {
    reasons.push("Unidentifiable retailer");
  }

  if (!safeExternalUrl(offer.affiliateUrl || offer.productUrl)) {
    reasons.push("Invalid or missing retailer URL");
  }

  if (
    !offer.lastFetchedAt ||
    Number.isNaN(new Date(offer.lastFetchedAt).getTime())
  ) {
    reasons.push("Missing or invalid fetch timestamp");
  }

  return {
    valid: reasons.length === 0,
    reasons,
    suspiciousOutlier: Boolean(offer.suspiciousOutlier),
  };
}

/**
 * Computes verified discount percentage ONLY when both prices are positive,
 * originalPrice > currentPrice, and currencies match.
 */
export function computeVerifiedDiscount(
  currentPrice: number | null,
  originalPrice: number | null,
  sameCurrency = true
): number | null {
  if (!sameCurrency) return null;
  if (
    currentPrice === null ||
    originalPrice === null ||
    !Number.isFinite(currentPrice) ||
    !Number.isFinite(originalPrice) ||
    currentPrice <= 0 ||
    originalPrice <= currentPrice
  ) {
    return null;
  }
  return Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
}

/**
 * Flags extreme low price outliers (e.g. a ₹199 phone case or cable mixed into
 * a ₹25,000+ smartphone comparison) so they never win "Best Verified Price".
 */
export function applyOutlierDetection(offers: RetailerOffer[]): RetailerOffer[] {
  const validPrices = offers
    .map((o) => o.currentPrice)
    .filter((p): p is number => p !== null && Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  if (validPrices.length < 3) {
    return offers;
  }

  const mid = Math.floor(validPrices.length / 2);
  const median =
    validPrices.length % 2 === 0
      ? (validPrices[mid - 1] + validPrices[mid]) / 2
      : validPrices[mid];

  // If median is substantial (>= ₹1,500), anything below 35% of median is an extreme outlier
  const lowThreshold = median >= 1500 ? median * 0.35 : median * 0.2;

  return offers.map((offer) => {
    if (offer.currentPrice !== null && offer.currentPrice < lowThreshold) {
      return {
        ...offer,
        suspiciousOutlier: true,
        validationErrors: [
          ...(offer.validationErrors ?? []),
          `Extreme low price outlier (${offer.currentPrice} vs median ${Math.round(
            median
          )})`,
        ],
      };
    }
    return offer;
  });
}

/**
 * Validates, deduplicates, and flags outliers across an offer set.
 */
export function sanitizeAndValidateOffers(
  offers: RetailerOffer[],
  expectedCurrency = "INR"
): {
  verifiedOffers: RetailerOffer[];
  unverifiedOffers: RetailerOffer[];
  rejectedOffers: { offer: RetailerOffer; reasons: string[] }[];
} {
  const withOutliers = applyOutlierDetection(offers);
  const verifiedOffers: RetailerOffer[] = [];
  const unverifiedOffers: RetailerOffer[] = [];
  const rejectedOffers: { offer: RetailerOffer; reasons: string[] }[] = [];

  for (const offer of withOutliers) {
    const check = validateOfferRecord(offer, expectedCurrency);
    if (!check.valid) {
      rejectedOffers.push({ offer, reasons: check.reasons });
      continue;
    }
    if (offer.uncertainMatch || offer.suspiciousOutlier) {
      unverifiedOffers.push(offer);
    } else {
      verifiedOffers.push(offer);
    }
  }

  return { verifiedOffers, unverifiedOffers, rejectedOffers };
}
