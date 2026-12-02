"use client";

import * as React from "react";
import { toast } from "sonner";
import type { NormalizedProduct } from "@/lib/types/product";

export interface CompareTrayItem {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  imageUrl: string;
  bestPrice: number | null;
  currency: string;
  isDemo: boolean;
}

interface CompareContextValue {
  items: CompareTrayItem[];
  wishlistIds: string[];
  addToCompare: (product: NormalizedProduct | CompareTrayItem) => void;
  removeFromCompare: (id: string) => void;
  clearCompare: () => void;
  isInCompare: (id: string) => boolean;
  toggleWishlist: (product: NormalizedProduct) => Promise<void>;
  isWishlisted: (id: string) => boolean;
}

const CompareContext = React.createContext<CompareContextValue | null>(null);

const COMPARE_STORAGE_KEY = "pricewise_compare_items_v1";
const LOCAL_WISHLIST_KEY = "pricewise_local_wishlist_v1";

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<CompareTrayItem[]>([]);
  const [wishlistIds, setWishlistIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(COMPARE_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CompareTrayItem[];
          if (Array.isArray(parsed)) setItems(parsed.slice(0, 4));
        }
        const savedWish = localStorage.getItem(LOCAL_WISHLIST_KEY);
        if (savedWish) {
          const parsedWish = JSON.parse(savedWish) as { id: string }[];
          if (Array.isArray(parsedWish)) setWishlistIds(parsedWish.map((w) => w.id));
        }
      } catch {
        // Ignore storage errors
      }
    });

    // Sync wishlist IDs from Supabase if authenticated
    fetch("/api/wishlist")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.configured && Array.isArray(data.items)) {
          setWishlistIds(
            data.items.map(
              (i: { external_product_key: string }) => i.external_product_key
            )
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const persistCompare = React.useCallback((next: CompareTrayItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }, []);

  const addToCompare = React.useCallback(
    (product: NormalizedProduct | CompareTrayItem) => {
      if (items.some((i) => i.id === product.id)) {
        persistCompare(items.filter((i) => i.id !== product.id));
        toast.info(`Removed ${product.name} from comparison`);
        return;
      }
      if (items.length >= 4) {
        toast.error("You can compare up to 4 products at a time.");
        return;
      }
      const item: CompareTrayItem = {
        id: product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        category: product.category,
        imageUrl: product.imageUrl,
        bestPrice: product.bestPrice,
        currency: product.currency,
        isDemo: product.isDemo,
      };
      persistCompare([...items, item]);
      toast.success(`Added ${product.name} to comparison`);
    },
    [items, persistCompare]
  );

  const removeFromCompare = React.useCallback(
    (id: string) => {
      persistCompare(items.filter((i) => i.id !== id));
    },
    [items, persistCompare]
  );

  const clearCompare = React.useCallback(() => {
    persistCompare([]);
  }, [persistCompare]);

  const isInCompare = React.useCallback(
    (id: string) => items.some((i) => i.id === id),
    [items]
  );

  const toggleWishlist = React.useCallback(
    async (product: NormalizedProduct) => {
      const exists = wishlistIds.includes(product.id);
      if (exists) {
        const res = await fetch(`/api/wishlist/${encodeURIComponent(product.id)}`, {
          method: "DELETE",
        });
        if (res.status === 503) {
          // Local browser fallback only when Supabase is unconfigured
          const raw = localStorage.getItem(LOCAL_WISHLIST_KEY);
          const list = raw ? (JSON.parse(raw) as NormalizedProduct[]) : [];
          const next = list.filter((x) => x.id !== product.id);
          localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(next));
          setWishlistIds((prev) => prev.filter((id) => id !== product.id));
          toast.info("Removed from local wishlist");
          return;
        }
        if (res.status === 401) {
          toast.error("Please sign in to manage your wishlist.");
          return;
        }
        if (res.ok) {
          setWishlistIds((prev) => prev.filter((id) => id !== product.id));
          toast.info("Removed from wishlist");
        }
        return;
      }

      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id }),
      });

      if (res.status === 503) {
        const raw = localStorage.getItem(LOCAL_WISHLIST_KEY);
        const list = raw ? (JSON.parse(raw) as NormalizedProduct[]) : [];
        const next = [product, ...list.filter((x) => x.id !== product.id)];
        localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(next));
        setWishlistIds((prev) => Array.from(new Set([product.id, ...prev])));
        toast.success("Saved to browser wishlist (configure Supabase for cloud sync)");
        return;
      }

      if (res.status === 401) {
        toast.error("Please sign in to save products to your wishlist.");
        return;
      }

      if (res.ok) {
        setWishlistIds((prev) => Array.from(new Set([product.id, ...prev])));
        toast.success("Saved to wishlist");
      } else {
        toast.error("Could not update wishlist.");
      }
    },
    [wishlistIds]
  );

  const isWishlisted = React.useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds]
  );

  return (
    <CompareContext.Provider
      value={{
        items,
        wishlistIds,
        addToCompare,
        removeFromCompare,
        clearCompare,
        isInCompare,
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const ctx = React.useContext(CompareContext);
  if (!ctx) {
    throw new Error("useCompare must be used inside CompareProvider");
  }
  return ctx;
}
