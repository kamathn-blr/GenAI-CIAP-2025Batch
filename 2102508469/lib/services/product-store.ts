import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedProduct, PriceHistoryPoint } from "@/lib/types/product";

interface PersistedCatalogPayload {
  products: Record<string, NormalizedProduct>;
  aliasToId: Record<string, string>;
  history: Record<string, PriceHistoryPoint[]>;
}

interface GlobalProductStore {
  products: Map<string, NormalizedProduct>;
  aliasToId: Map<string, string>;
  history: Map<string, PriceHistoryPoint[]>;
  hydratedFromDisk: boolean;
}

const g = globalThis as unknown as {
  __pricewiseProductStore?: GlobalProductStore;
};

function getStore(): GlobalProductStore {
  if (!g.__pricewiseProductStore) {
    g.__pricewiseProductStore = {
      products: new Map(),
      aliasToId: new Map(),
      history: new Map(),
      hydratedFromDisk: false,
    };
  }
  return g.__pricewiseProductStore;
}

function resolveCacheFilePath(): string {
  const nextCacheDir = path.join(process.cwd(), ".next", "cache", "pricewise");
  try {
    fs.mkdirSync(nextCacheDir, { recursive: true });
    return path.join(nextCacheDir, "catalog-store.json");
  } catch {
    const tmpDir = path.join(os.tmpdir(), "pricewise-cache");
    fs.mkdirSync(tmpDir, { recursive: true });
    return path.join(tmpDir, "catalog-store.json");
  }
}

function hydrateFromDiskOnce() {
  const store = getStore();
  if (store.hydratedFromDisk) return;
  store.hydratedFromDisk = true;

  try {
    const filePath = resolveCacheFilePath();
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedCatalogPayload>;

    if (parsed.products) {
      for (const [id, prod] of Object.entries(parsed.products)) {
        if (prod && !prod.isDemo) {
          store.products.set(id, prod);
        }
      }
    }
    if (parsed.aliasToId) {
      for (const [alias, id] of Object.entries(parsed.aliasToId)) {
        store.aliasToId.set(alias, id);
      }
    }
    if (parsed.history) {
      for (const [key, pts] of Object.entries(parsed.history)) {
        if (Array.isArray(pts)) {
          store.history.set(key, pts.filter((p) => !p.isDemo));
        }
      }
    }
  } catch {
    // Ignore corrupt or unreadable cache file
  }
}

function flushToDisk() {
  const store = getStore();
  try {
    const filePath = resolveCacheFilePath();
    // Cap stored entries to keep file compact and fast
    const entries = Array.from(store.products.entries()).slice(-500);
    const keepIds = new Set(entries.map(([id]) => id));

    const payload: PersistedCatalogPayload = {
      products: Object.fromEntries(entries),
      aliasToId: Object.fromEntries(
        Array.from(store.aliasToId.entries()).filter(([, id]) => keepIds.has(id))
      ),
      history: Object.fromEntries(
        Array.from(store.history.entries()).filter(([id]) => keepIds.has(id))
      ),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload), "utf8");
  } catch {
    // Non-fatal in read-only filesystems
  }
}

function indexProductAliases(store: GlobalProductStore, p: NormalizedProduct) {
  store.aliasToId.set(p.id, p.id);
  store.aliasToId.set(p.slug, p.id);
  if (p.identifiers.googleProductId) {
    store.aliasToId.set(`serpapi-${p.identifiers.googleProductId}`, p.id);
    store.aliasToId.set(p.identifiers.googleProductId, p.id);
  }
  if (p.identifiers.asin) {
    store.aliasToId.set(`amz-${p.identifiers.asin}`, p.id);
    store.aliasToId.set(p.identifiers.asin, p.id);
  }
  if (p.identifiers.fsn) {
    store.aliasToId.set(`fk-${p.identifiers.fsn}`, p.id);
    store.aliasToId.set(p.identifiers.fsn, p.id);
  }
  if (p.identifiers.ebayItemId) {
    store.aliasToId.set(`ebay-${p.identifiers.ebayItemId}`, p.id);
  }
}

export function saveLiveProductsToStore(products: NormalizedProduct[]) {
  hydrateFromDiskOnce();
  const store = getStore();
  let changed = false;

  for (const p of products) {
    if (p.isDemo) continue;
    store.products.set(p.id, p);
    indexProductAliases(store, p);
    changed = true;

    if (p.bestPrice !== null && p.bestPrice > 0) {
      const existing = store.history.get(p.id) ?? [];
      const last = existing[existing.length - 1];
      const samePriceRecently =
        last &&
        last.price === p.bestPrice &&
        Math.abs(
          new Date(p.lastUpdatedAt).getTime() -
            new Date(last.recordedAt).getTime()
        ) < 60_000;

      if (!samePriceRecently) {
        const point: PriceHistoryPoint = {
          recordedAt: p.lastUpdatedAt,
          price: p.bestPrice,
          originalPrice: p.bestOriginalPrice,
          retailerName:
            p.lowestPriceRetailer || p.offers[0]?.retailerName || "Live Retailer",
          providerId: p.sourceProviders[0] || "serpapi",
          sourceType: "verified_snapshot",
          isDemo: false,
        };
        store.history.set(p.id, [...existing, point].slice(-120));
      }
    }
  }

  if (changed) {
    flushToDisk();
  }
}

export function getLiveProductFromStore(
  idOrAlias: string
): NormalizedProduct | null {
  hydrateFromDiskOnce();
  const store = getStore();

  const direct = store.products.get(idOrAlias);
  if (direct) return direct;

  const mappedId = store.aliasToId.get(idOrAlias);
  if (mappedId) {
    return store.products.get(mappedId) ?? null;
  }

  // Re-hydrate from disk if another worker wrote a newer entry
  store.hydratedFromDisk = false;
  hydrateFromDiskOnce();

  const afterDirect = store.products.get(idOrAlias);
  if (afterDirect) return afterDirect;
  const afterAlias = store.aliasToId.get(idOrAlias);
  return afterAlias ? store.products.get(afterAlias) ?? null : null;
}

export function getAllLiveProductsFromStore(): NormalizedProduct[] {
  hydrateFromDiskOnce();
  const store = getStore();
  return Array.from(store.products.values()).sort((a, b) =>
    b.lastUpdatedAt.localeCompare(a.lastUpdatedAt)
  );
}

export function getLiveHistoryFromStore(idOrAlias: string): PriceHistoryPoint[] {
  hydrateFromDiskOnce();
  const store = getStore();
  const resolvedId = store.aliasToId.get(idOrAlias) ?? idOrAlias;
  return store.history.get(resolvedId) ?? [];
}
