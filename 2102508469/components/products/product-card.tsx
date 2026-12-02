"use client";

import Link from "next/link";
import {
  Check,
  Clock,
  GitCompareArrows,
  Heart,
  Star,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PriceStatusBadge } from "@/components/products/price-status-badge";
import { useCompare } from "@/components/providers/compare-context";
import type { NormalizedProduct } from "@/lib/types/product";
import { cn, formatPrice, formatRelativeTime } from "@/lib/utils";

export function ProductCard({ product }: { product: NormalizedProduct }) {
  const { addToCompare, isInCompare, toggleWishlist, isWishlisted } =
    useCompare();

  const compared = isInCompare(product.id);
  const wishlisted = isWishlisted(product.id);
  const detailsHref = `/products/${encodeURIComponent(product.id)}`;
  const primaryAvailability = product.offers[0]?.availability ?? "unknown";

  return (
    <Card className="group flex flex-col overflow-hidden border-border bg-white transition-all hover:border-slate-300 hover:shadow-md dark:bg-card">
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-border bg-slate-50 dark:bg-muted/40">
        <Link href={detailsHref} className="block h-full w-full">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-full w-full object-contain p-4 transition-transform duration-300 group-hover:scale-103"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No image available
            </div>
          )}
        </Link>

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <PriceStatusBadge status={product.priceStatus} isDemo={product.isDemo} />
          {product.bestDiscountPercent && product.bestDiscountPercent > 0 ? (
            <Badge variant="success" className="font-semibold">
              {product.bestDiscountPercent}% OFF
            </Badge>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product)}
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          className={cn(
            "absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white/95 shadow-2xs transition hover:scale-105 cursor-pointer dark:bg-card",
            wishlisted ? "text-rose-500" : "text-slate-400 hover:text-gray-900 dark:hover:text-foreground"
          )}
        >
          <Heart className={cn("h-4 w-4", wishlisted && "fill-current")} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-muted-foreground">
          <span className="font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {product.brand}
          </span>
          {product.rating !== null && (
            <span className="inline-flex items-center gap-1 font-medium text-gray-900 dark:text-foreground">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {product.rating.toFixed(1)}
              {product.reviewCount > 0 && (
                <span className="text-slate-500">
                  ({product.reviewCount.toLocaleString("en-IN")})
                </span>
              )}
            </span>
          )}
        </div>

        <Link
          href={detailsHref}
          className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 hover:text-emerald-700 dark:text-foreground dark:hover:text-emerald-400"
        >
          {product.name}
        </Link>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-xl font-bold tracking-tight text-gray-900 dark:text-foreground">
            {formatPrice(product.bestPrice, product.currency)}
          </span>
          {product.bestOriginalPrice &&
          product.bestPrice &&
          product.bestOriginalPrice > product.bestPrice ? (
            <span className="text-xs text-slate-400 line-through">
              {formatPrice(product.bestOriginalPrice, product.currency)}
            </span>
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-muted-foreground">
          {product.lowestPriceRetailer && (
            <span className="inline-flex items-center gap-1">
              <Store className="h-3.5 w-3.5 text-slate-400" />
              Best at{" "}
              <strong className="font-semibold text-gray-900 dark:text-foreground">
                {product.lowestPriceRetailer}
              </strong>
            </span>
          )}
          <span>
            {product.sellerCount} {product.sellerCount === 1 ? "seller" : "sellers"}
          </span>
          <span className="capitalize">
            {primaryAvailability === "in_stock"
              ? "In stock"
              : primaryAvailability === "out_of_stock"
                ? "Out of stock"
                : "Check store"}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>Updated {formatRelativeTime(product.lastUpdatedAt)}</span>
        </div>

        <div className="mt-auto flex items-center gap-2 pt-4">
          <Button variant="emerald" size="sm" className="flex-1" asChild>
            <Link href={detailsHref}>Compare Prices</Link>
          </Button>
          <Button
            variant={compared ? "secondary" : "outline"}
            size="sm"
            onClick={() => addToCompare(product)}
            aria-label="Toggle compare"
          >
            {compared ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <GitCompareArrows className="h-3.5 w-3.5" />
            )}
            <span className="sr-only sm:not-sr-only">
              {compared ? "Added" : "Compare"}
            </span>
          </Button>
        </div>
      </div>
    </Card>
  );
}
