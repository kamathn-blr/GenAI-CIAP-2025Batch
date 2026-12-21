import assert from "node:assert/strict";
import test from "node:test";
import { classifyPriceFreshness } from "@/lib/config/freshness";
import {
  applyOutlierDetection,
  computeVerifiedDiscount,
  sanitizeAndValidateOffers,
  validateOfferRecord,
} from "@/lib/providers/price-validator";
import type { RetailerOffer } from "@/lib/types/product";

function makeOffer(overrides: Partial<RetailerOffer> = {}): RetailerOffer {
  return {
    id: overrides.id ?? "offer-1",
    retailerName: overrides.retailerName ?? "Amazon.in",
    retailerSlug: overrides.retailerSlug ?? "amazon-in",
    productTitle: overrides.productTitle ?? "Apple iPhone 16 (128GB)",
    listingIdentifier: overrides.listingIdentifier ?? "B0TEST123",
    productUrl: overrides.productUrl ?? "https://www.amazon.in/dp/B0TEST123",
    currentPrice:
      overrides.currentPrice !== undefined ? overrides.currentPrice : 69900,
    originalPrice:
      overrides.originalPrice !== undefined ? overrides.originalPrice : 79900,
    currency: overrides.currency ?? "INR",
    shippingCost:
      overrides.shippingCost !== undefined ? overrides.shippingCost : 0,
    estimatedTotal:
      overrides.estimatedTotal !== undefined ? overrides.estimatedTotal : 69900,
    discountPercent: 13,
    rating: 4.7,
    reviewCount: 500,
    availability: "in_stock",
    lastFetchedAt: overrides.lastFetchedAt ?? new Date().toISOString(),
    sourceProvider: "serpapi",
    priceStatus: "verified_live",
    matchConfidence: 1,
    isDemo: false,
    ...overrides,
  };
}

test("rejects missing, zero, negative prices, invalid currency, and invalid URLs", () => {
  assert.equal(validateOfferRecord(makeOffer({ currentPrice: null })).valid, false);
  assert.equal(validateOfferRecord(makeOffer({ currentPrice: 0 })).valid, false);
  assert.equal(validateOfferRecord(makeOffer({ currentPrice: -500 })).valid, false);
  assert.equal(validateOfferRecord(makeOffer({ currency: "USD" }), "INR").valid, false);
  assert.equal(validateOfferRecord(makeOffer({ currency: "BAD" }), "INR").valid, false);
  assert.equal(validateOfferRecord(makeOffer({ productUrl: "javascript:alert(1)" })).valid, false);
  assert.equal(validateOfferRecord(makeOffer({ retailerName: "Unknown" })).valid, false);
  assert.equal(validateOfferRecord(makeOffer()).valid, true);
});

test("flags extreme low price outliers so they cannot win Best Price", () => {
  const offers = [
    makeOffer({ id: "o1", retailerName: "Amazon.in", currentPrice: 69900 }),
    makeOffer({ id: "o2", retailerName: "Flipkart", currentPrice: 70900 }),
    makeOffer({ id: "o3", retailerName: "Croma", currentPrice: 71900 }),
    makeOffer({ id: "o4", retailerName: "Sketchy Store", currentPrice: 499 }),
  ];

  const flagged = applyOutlierDetection(offers);
  assert.equal(flagged[3].suspiciousOutlier, true);

  const { verifiedOffers, unverifiedOffers } = sanitizeAndValidateOffers(offers, "INR");
  assert.equal(verifiedOffers.length, 3);
  assert.equal(unverifiedOffers.length, 1);
  assert.equal(unverifiedOffers[0].retailerName, "Sketchy Store");
});

test("unknown shipping never becomes 0 and estimatedTotal stays null", () => {
  const offer = makeOffer({
    currentPrice: 42999,
    shippingCost: null,
    estimatedTotal: null,
  });
  const check = validateOfferRecord(offer);
  assert.equal(check.valid, true);
  assert.equal(offer.shippingCost, null);
  assert.equal(offer.estimatedTotal, null);
});

test("computes verified discount only on matching currency and valid originalPrice > currentPrice", () => {
  assert.equal(computeVerifiedDiscount(69900, 79900, true), 13);
  assert.equal(computeVerifiedDiscount(69900, 69900, true), null);
  assert.equal(computeVerifiedDiscount(69900, 50000, true), null);
  assert.equal(computeVerifiedDiscount(69900, 79900, false), null);
});

test("classifies price freshness accurately across live, cached, stale, and unavailable", () => {
  const now = new Date().toISOString();
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  assert.equal(
    classifyPriceFreshness({ lastFetchedAt: now, isDemo: false, currentPrice: 50000 }).status,
    "verified_live"
  );
  assert.equal(
    classifyPriceFreshness({ lastFetchedAt: now, isDemo: false, currentPrice: 50000, fromCache: true }).status,
    "cached"
  );
  assert.equal(
    classifyPriceFreshness({ lastFetchedAt: twoHoursAgo, isDemo: false, currentPrice: 50000 }).status,
    "cached"
  );
  assert.equal(
    classifyPriceFreshness({ lastFetchedAt: twoDaysAgo, isDemo: false, currentPrice: 50000 }).status,
    "stale"
  );
  assert.equal(
    classifyPriceFreshness({ lastFetchedAt: now, isDemo: false, currentPrice: null }).status,
    "unavailable"
  );
});
