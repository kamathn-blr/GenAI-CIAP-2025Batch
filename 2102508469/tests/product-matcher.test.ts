import assert from "node:assert/strict";
import test from "node:test";
import {
  buildVariantSignature,
  evaluateProductMatch,
  extractVariantAttributes,
  mergeNormalizedProducts,
} from "@/lib/providers/product-matcher";
import type { NormalizedProduct } from "@/lib/types/product";

function makeProduct(overrides: Partial<NormalizedProduct>): NormalizedProduct {
  const name = overrides.name ?? "Apple iPhone 16 (128GB)";
  const variantAttributes =
    overrides.variantAttributes ?? extractVariantAttributes(name);
  return {
    id: overrides.id ?? "p1",
    slug: overrides.slug ?? "p1",
    name,
    brand: overrides.brand ?? "Apple",
    model: overrides.model ?? "iPhone 16",
    category: overrides.category ?? "smartphones",
    categoryName: "Smartphones",
    description: "",
    imageUrl: "",
    galleryUrls: [],
    identifiers: overrides.identifiers ?? {},
    variantAttributes,
    variantSignature:
      overrides.variantSignature ?? buildVariantSignature(variantAttributes),
    specifications: {},
    highlights: [],
    rating: 4.7,
    reviewCount: 100,
    offers: overrides.offers ?? [],
    bestPrice: 69900,
    bestOriginalPrice: 79900,
    bestDiscountPercent: 13,
    lowestPriceRetailer: "Flipkart",
    sellerCount: 1,
    currency: "INR",
    priceStatus: "verified_live",
    isDemo: overrides.isDemo ?? false,
    lastUpdatedAt: "2026-12-01T00:00:00.000Z",
    sourceProviders: ["serpapi"],
  };
}

test("never merges 128GB smartphone with 256GB variant", () => {
  const p128 = makeProduct({
    id: "iph-128",
    name: "Apple iPhone 16 (128GB)",
    identifiers: { ean: "12345" },
  });
  const p256 = makeProduct({
    id: "iph-256",
    name: "Apple iPhone 16 (256GB)",
    identifiers: { ean: "12345" },
  });

  const evalRes = evaluateProductMatch(p128, p256);
  assert.equal(evalRes.matched, false);
  assert.match(evalRes.reason, /Storage variant mismatch/i);

  const merged = mergeNormalizedProducts([p128, p256]);
  assert.equal(merged.length, 2);
});

test("never merges 8GB RAM laptop with 16GB RAM variant", () => {
  const l8 = makeProduct({
    id: "mac-8",
    category: "laptops",
    name: "Apple MacBook Air 13 M3 8GB RAM 256GB SSD",
  });
  const l16 = makeProduct({
    id: "mac-16",
    category: "laptops",
    name: "Apple MacBook Air 13 M3 16GB RAM 256GB SSD",
  });

  const evalRes = evaluateProductMatch(l8, l16);
  assert.equal(evalRes.matched, false);
  assert.match(evalRes.reason, /RAM variant mismatch/i);
});

test("never merges demo and live products", () => {
  const live = makeProduct({ id: "live-1", isDemo: false });
  const demo = makeProduct({ id: "demo-1", isDemo: true });
  const evalRes = evaluateProductMatch(live, demo);
  assert.equal(evalRes.matched, false);
});

test("never merges RTX 4050 laptop with RTX 4060 variant", () => {
  const rtx4050 = makeProduct({
    id: "loq-4050",
    brand: "Lenovo",
    model: "LOQ 15",
    category: "laptops",
    name: "Lenovo LOQ 15 Ryzen 7 16GB 512GB RTX 4050 Laptop",
  });
  const rtx4060 = makeProduct({
    id: "loq-4060",
    brand: "Lenovo",
    model: "LOQ 15",
    category: "laptops",
    name: "Lenovo LOQ 15 Ryzen 7 16GB 512GB RTX 4060 Laptop",
  });

  const evalRes = evaluateProductMatch(rtx4050, rtx4060);
  assert.equal(evalRes.matched, false);
  assert.match(evalRes.reason, /GPU variant mismatch/i);
});

test("never merges different generations or conflicting purchasable colors", () => {
  const s24 = makeProduct({
    id: "s24",
    brand: "Samsung",
    model: "Galaxy S24",
    name: "Samsung Galaxy S24 5G (256GB, Black)",
  });
  const s25 = makeProduct({
    id: "s25",
    brand: "Samsung",
    model: "Galaxy S25",
    name: "Samsung Galaxy S25 5G (256GB, Black)",
  });
  assert.equal(evaluateProductMatch(s24, s25).matched, false);

  const ipBlack = makeProduct({
    id: "ip-blk",
    name: "Apple iPhone 16 (128GB, Black)",
  });
  const ipPink = makeProduct({
    id: "ip-pnk",
    name: "Apple iPhone 16 (128GB, Pink)",
  });
  assert.equal(evaluateProductMatch(ipBlack, ipPink).matched, false);
});

test("never matches smartphone accessory against smartphone", () => {
  const phone = makeProduct({ id: "ip16", name: "Apple iPhone 16 (128GB)" });
  const phoneCase = makeProduct({
    id: "ip16-case",
    name: "Apple iPhone 16 (128GB) Silicone Back Cover Case",
  });
  assert.equal(evaluateProductMatch(phone, phoneCase).matched, false);
});

test("merges identical variant across providers by ASIN/EAN", () => {
  const fromSerp = makeProduct({
    id: "serp-op13r",
    brand: "OnePlus",
    model: "13R",
    name: "OnePlus 13R 5G (12GB RAM, 256GB)",
    identifiers: { asin: "B0OP13R256" },
    offers: [
      {
        id: "o1",
        retailerName: "Flipkart",
        retailerSlug: "flipkart",
        productTitle: "OnePlus 13R 5G (12GB RAM, 256GB)",
        listingIdentifier: "fk-1",
        productUrl: "https://www.flipkart.com/op13r",
        currentPrice: 43999,
        originalPrice: 44999,
        currency: "INR",
        shippingCost: 0,
        estimatedTotal: 43999,
        discountPercent: 2,
        rating: 4.5,
        reviewCount: 100,
        availability: "in_stock",
        lastFetchedAt: "2026-12-01T00:00:00.000Z",
        sourceProvider: "serpapi",
        priceStatus: "verified_live",
        matchConfidence: 1,
        isDemo: false,
      },
    ],
  });

  const fromAmz = makeProduct({
    id: "amz-op13r",
    brand: "OnePlus",
    model: "13R",
    name: "OnePlus 13R 5G Nebula Noir (12GB RAM, 256GB Storage)",
    identifiers: { asin: "B0OP13R256" },
    offers: [
      {
        id: "o2",
        retailerName: "Amazon.in",
        retailerSlug: "amazon-in",
        productTitle: "OnePlus 13R 5G 12GB/256GB",
        listingIdentifier: "B0OP13R256",
        productUrl: "https://www.amazon.in/dp/B0OP13R256",
        currentPrice: 42999,
        originalPrice: 44999,
        currency: "INR",
        shippingCost: 0,
        estimatedTotal: 42999,
        discountPercent: 4,
        rating: 4.5,
        reviewCount: 200,
        availability: "in_stock",
        lastFetchedAt: "2026-12-01T01:00:00.000Z",
        sourceProvider: "amazon_creators",
        priceStatus: "verified_live",
        matchConfidence: 1,
        isDemo: false,
      },
    ],
  });

  const merged = mergeNormalizedProducts([fromSerp, fromAmz]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].offers.length, 2);
  assert.equal(merged[0].bestPrice, 42999);
  assert.equal(merged[0].lowestPriceRetailer, "Amazon.in");
});
