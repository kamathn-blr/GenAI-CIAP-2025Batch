"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownRight, Heart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PriceAlertDialog } from "@/components/products/alert-dialog";
import type { NormalizedProduct } from "@/lib/types/product";
import { formatPrice } from "@/lib/utils";

interface WishlistEntry {
  id: string;
  external_product_key: string;
  saved_price: number | null;
  currency: string;
  product_snapshot: NormalizedProduct;
  liveProduct?: NormalizedProduct | null;
}

const LOCAL_WISHLIST_KEY = "pricewise_local_wishlist_v1";

export default function WishlistPage() {
  const [items, setItems] = React.useState<WishlistEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [configured, setConfigured] = React.useState(true);
  const [unauthenticated, setUnauthenticated] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    fetch("/api/wishlist")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        const data = await res.json();
        if (!active) return;
        if (!data.configured) {
          setConfigured(false);
          const raw = localStorage.getItem(LOCAL_WISHLIST_KEY);
          const localItems = raw ? (JSON.parse(raw) as NormalizedProduct[]) : [];
          setItems(
            localItems.map((p) => ({
              id: p.id,
              external_product_key: p.id,
              saved_price: p.bestPrice,
              currency: p.currency,
              product_snapshot: p,
              liveProduct: p,
            }))
          );
        } else {
          setConfigured(true);
          setItems(data.items ?? []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const removeItem = async (item: WishlistEntry) => {
    if (!configured) {
      const raw = localStorage.getItem(LOCAL_WISHLIST_KEY);
      const localItems = raw ? (JSON.parse(raw) as NormalizedProduct[]) : [];
      localStorage.setItem(
        LOCAL_WISHLIST_KEY,
        JSON.stringify(
          localItems.filter((p) => p.id !== item.external_product_key)
        )
      );
      setItems((prev) =>
        prev.filter((i) => i.external_product_key !== item.external_product_key)
      );
      toast.info("Removed from local wishlist");
      return;
    }

    const res = await fetch(
      `/api/wishlist/${encodeURIComponent(item.external_product_key)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setItems((prev) =>
        prev.filter((i) => i.external_product_key !== item.external_product_key)
      );
      toast.info("Removed from wishlist");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Heart className="h-6 w-6 text-rose-500" />
            Saved Wishlist
          </h1>
          <p className="text-sm text-muted-foreground">
            Track saved products, price changes since saving, and create instant alerts.
          </p>
        </div>
        {!configured && (
          <Badge variant="info">
            Local Browser Storage (Supabase Auth needed for cloud sync)
          </Badge>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : unauthenticated ? (
        <Card className="p-8 text-center">
          <p className="font-semibold">Sign in to access your cloud wishlist</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your saved items persist securely in Supabase PostgreSQL with Row Level Security.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button asChild>
              <Link href="/login">Log in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/signup">Create account</Link>
            </Button>
          </div>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="font-semibold">Your wishlist is empty</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Click the heart icon on any product to track it here.
          </p>
          <Button className="mt-4" asChild>
            <Link href="/search">Explore Products</Link>
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const product = item.liveProduct ?? item.product_snapshot;
            const currentPrice = product?.bestPrice ?? item.saved_price;
            const savedPrice = item.saved_price;
            const priceDiff =
              currentPrice !== null && savedPrice !== null
                ? currentPrice - savedPrice
                : 0;

            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row">
                  <Link
                    href={`/products/${encodeURIComponent(item.external_product_key)}`}
                    className="flex h-28 w-28 shrink-0 items-center justify-center rounded-lg bg-muted/40 p-2"
                  >
                    {product?.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">No image</span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <Link
                        href={`/products/${encodeURIComponent(item.external_product_key)}`}
                        className="font-semibold hover:underline"
                      >
                        {product?.name || item.external_product_key}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-lg font-bold">
                          {formatPrice(currentPrice, item.currency)}
                        </span>
                        {priceDiff < 0 && (
                          <Badge variant="success">
                            <ArrowDownRight className="h-3 w-3" />
                            Dropped {formatPrice(Math.abs(priceDiff), item.currency)}
                          </Badge>
                        )}
                        {priceDiff > 0 && (
                          <Badge variant="warning">
                            +{formatPrice(priceDiff, item.currency)} since saved
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {product && (
                        <PriceAlertDialog
                          product={product}
                          triggerLabel="Create Alert"
                        />
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeItem(item)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                        Remove
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
