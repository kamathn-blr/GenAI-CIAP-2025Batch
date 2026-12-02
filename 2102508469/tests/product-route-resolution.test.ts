import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isDemoModeEnabled } from "@/lib/config/env";
import {
  getLiveHistoryFromStore,
  getLiveProductFromStore,
  saveLiveProductsToStore,
} from "@/lib/services/product-store";
import type { NormalizedProduct } from "@/lib/types/product";
import { TEST_SMARTPHONE_ONEPLUS } from "./fixtures";

const CACHE_FILE = path.join(
  process.cwd(),
  ".next",
  "cache",
  "pricewise",
  "catalog-store.json"
);

function resetInMemoryStore() {
  const g = globalThis as unknown as { __pricewiseProductStore?: unknown };
  delete g.__pricewiseProductStore;
}

test("strict live-only runtime mode is enforced", () => {
  assert.equal(isDemoModeEnabled(), false);
});

test("product-store resolves serpapi-<id>, raw id, slug, and survives server restart via disk cache", (t) => {
  const previousCache = fs.existsSync(CACHE_FILE)
    ? fs.readFileSync(CACHE_FILE, "utf8")
    : null;

  t.after(() => {
    resetInMemoryStore();
    if (previousCache === null) {
      if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE);
    } else {
      fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
      fs.writeFileSync(CACHE_FILE, previousCache, "utf8");
    }
  });

  const sampleSerpProduct: NormalizedProduct = {
    ...TEST_SMARTPHONE_ONEPLUS,
    id: "serpapi-12742695002809623985",
    slug: "test-serpapi-12742695002809623985",
    name: "Apple iPhone 16 (128 GB) - Black",
    brand: "Apple",
    identifiers: { googleProductId: "12742695002809623985" },
    sourceProviders: ["serpapi"],
    priceStatus: "verified_live",
    isDemo: false,
    lastUpdatedAt: new Date().toISOString(),
  };

  resetInMemoryStore();
  saveLiveProductsToStore([sampleSerpProduct]);

  assert.equal(
    getLiveProductFromStore("serpapi-12742695002809623985")?.name,
    sampleSerpProduct.name
  );
  assert.equal(
    getLiveProductFromStore("12742695002809623985")?.id,
    sampleSerpProduct.id
  );
  assert.equal(
    getLiveProductFromStore("test-serpapi-12742695002809623985")?.id,
    sampleSerpProduct.id
  );

  // Simulate separate Next.js route chunk / fresh server restart
  resetInMemoryStore();

  const rehydrated = getLiveProductFromStore("serpapi-12742695002809623985");
  assert.ok(rehydrated, "product must re-hydrate cleanly from disk cache");
  assert.equal(rehydrated.id, "serpapi-12742695002809623985");
  assert.equal(rehydrated.bestPrice, sampleSerpProduct.bestPrice);

  const snapshots = getLiveHistoryFromStore("serpapi-12742695002809623985");
  assert.ok(snapshots.length >= 1, "snapshot price history should be recorded");
  assert.equal(snapshots[0].isDemo, false);
});

test("product-store ignores demo items and returns null for unknown IDs", (t) => {
  const previousCache = fs.existsSync(CACHE_FILE)
    ? fs.readFileSync(CACHE_FILE, "utf8")
    : null;

  t.after(() => {
    resetInMemoryStore();
    if (previousCache === null) {
      if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE);
    } else {
      fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
      fs.writeFileSync(CACHE_FILE, previousCache, "utf8");
    }
  });

  const demoProduct: NormalizedProduct = {
    ...TEST_SMARTPHONE_ONEPLUS,
    id: "demo-should-be-ignored",
    isDemo: true,
  };

  resetInMemoryStore();
  saveLiveProductsToStore([demoProduct]);

  assert.equal(getLiveProductFromStore("demo-should-be-ignored"), null);
  assert.equal(getLiveProductFromStore("serpapi-nonexistent-0000000"), null);
});
