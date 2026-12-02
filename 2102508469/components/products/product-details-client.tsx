"use client";

import * as React from "react";
import Link from "next/link";
import {
  Check,
  ExternalLink,
  GitCompareArrows,
  Heart,
  RefreshCw,
  Shield,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PriceAlertDialog } from "@/components/products/alert-dialog";
import { PriceHistoryChart } from "@/components/products/price-history-chart";
import { PriceStatusBadge } from "@/components/products/price-status-badge";
import { ProductCard } from "@/components/products/product-card";
import { RetailerTable } from "@/components/products/retailer-table";
import { useCompare } from "@/components/providers/compare-context";
import type {
  NormalizedProduct,
  PriceHistoryPoint,
  PriceHistoryStats,
} from "@/lib/types/product";
import { formatPrice, formatRelativeTime, safeExternalUrl } from "@/lib/utils";

export function ProductDetailsClient({
  initialProduct,
  initialHistory,
  initialHistoryStats,
  relatedProducts,
}: {
  initialProduct: NormalizedProduct;
  initialHistory: PriceHistoryPoint[];
  initialHistoryStats: PriceHistoryStats;
  relatedProducts: NormalizedProduct[];
}) {
  const { addToCompare, isInCompare, toggleWishlist, isWishlisted } =
    useCompare();

  const [product, setProduct] = React.useState(initialProduct);
  const [selectedImage, setSelectedImage] = React.useState(
    initialProduct.galleryUrls[0] || initialProduct.imageUrl
  );
  const [refreshing, setRefreshing] = React.useState(false);

  const compared = isInCompare(product.id);
  const wishlisted = isWishlisted(product.id);
  const bestOffer = product.offers[0];
  const bestVisitUrl = safeExternalUrl(
    bestOffer?.affiliateUrl || bestOffer?.productUrl
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(product.id)}/refresh`,
        { method: "POST" }
      );
      const data = await res.json();
      if (data.product) setProduct(data.product);
      if (data.refreshed) {
        toast.success("Offers refreshed from live providers.");
      } else {
        toast.info(data.warnings?.[0] || "No new live price changes found.");
      }
    } catch {
      toast.error("Failed to refresh live prices.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span>/</span>
        <Link
          href={`/search?category=${encodeURIComponent(product.category)}`}
          className="hover:text-foreground"
        >
          {product.categoryName}
        </Link>
        <span>/</span>
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      {/* Hero Product Overview */}
      <DataSourceIndicator
        mode={
          product.priceStatus === "cached"
            ? "mixed"
            : product.priceStatus === "verified_live"
              ? "live"
              : "unconfigured"
        }
        providers={product.sourceProviders}
      />
      <div className="grid gap-8 lg:grid-cols-[440px_1fr]">
        {/* Gallery */}
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-card p-6">
            {selectedImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedImage}
                alt={product.name}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-sm text-muted-foreground">No image</span>
            )}
          </div>
          {product.galleryUrls.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.galleryUrls.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(url)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-card p-1 cursor-pointer ${
                    selectedImage === url ? "border-ring ring-2 ring-ring/20" : "border-border"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`${product.name} view ${idx + 1}`}
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Summary & Actions */}
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{product.brand}</Badge>
              <Badge variant="secondary">{product.categoryName}</Badge>
              <PriceStatusBadge
                status={product.priceStatus}
                isDemo={product.isDemo}
              />
              {product.variantSignature !== "base" && (
                <Badge variant="info">{product.variantSignature}</Badge>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              {product.rating !== null && (
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {product.rating.toFixed(1)}
                  <span className="text-muted-foreground">
                    ({product.reviewCount.toLocaleString("en-IN")} reviews)
                  </span>
                </span>
              )}
              {product.model && <span>Model: {product.model}</span>}
              <span>Updated {formatRelativeTime(product.lastUpdatedAt)}</span>
            </div>
          </div>

          {/* Best Price Box */}
          <Card className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Best Available Price ({product.sellerCount}{" "}
                  {product.sellerCount === 1 ? "seller" : "sellers"})
                </p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="text-3xl font-bold tracking-tight">
                    {formatPrice(product.bestPrice, product.currency)}
                  </span>
                  {product.bestOriginalPrice &&
                  product.bestPrice &&
                  product.bestOriginalPrice > product.bestPrice ? (
                    <span className="text-sm text-muted-foreground line-through">
                      {formatPrice(product.bestOriginalPrice, product.currency)}
                    </span>
                  ) : null}
                  {product.bestDiscountPercent ? (
                    <Badge variant="success">
                      {product.bestDiscountPercent}% OFF
                    </Badge>
                  ) : null}
                </div>
                {product.lowestPriceRetailer && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Lowest verified offer at{" "}
                    <strong className="text-foreground">
                      {product.lowestPriceRetailer}
                    </strong>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {bestVisitUrl && (
                  <Button variant="emerald" asChild>
                    <a
                      href={bestVisitUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Visit {product.lowestPriceRetailer || "Store"}
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={handleRefresh}
                  disabled={refreshing}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                  />
                  Refresh
                </Button>
              </div>
            </div>
          </Card>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          {product.highlights.length > 0 && (
            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
              {product.highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}

          {product.warranty && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Shield className="h-4 w-4 text-emerald-600" />
              <span>{product.warranty}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              variant={wishlisted ? "secondary" : "outline"}
              onClick={() => toggleWishlist(product)}
            >
              <Heart
                className={`h-4 w-4 ${
                  wishlisted ? "fill-rose-500 text-rose-500" : ""
                }`}
              />
              {wishlisted ? "Saved in Wishlist" : "Add to Wishlist"}
            </Button>

            <Button
              variant={compared ? "emerald" : "outline"}
              onClick={() => addToCompare(product)}
            >
              <GitCompareArrows className="h-4 w-4" />
              {compared ? "In Comparison" : "Add to Compare"}
            </Button>

            <PriceAlertDialog product={product} />
          </div>
        </div>
      </div>

      {/* Retailer Price Comparison Table */}
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            Retailer Price Comparison
          </h2>
          <p className="text-sm text-muted-foreground">
            Sorted by estimated total cost where shipping is verified. Unknown
            shipping is never treated as ₹0.
          </p>
        </div>
        <RetailerTable offers={product.offers} />
      </section>

      {/* Price History Graph */}
      <section>
        <PriceHistoryChart
          points={initialHistory}
          stats={initialHistoryStats}
          currency={product.currency}
        />
      </section>

      {/* Technical Specifications & Identifiers */}
      <section className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Technical Specifications</CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(product.specifications).length > 0 ? (
              <dl className="divide-y divide-border text-sm">
                {Object.entries(product.specifications).map(([k, v]) => (
                  <div
                    key={k}
                    className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-3"
                  >
                    <dt className="font-medium text-muted-foreground">{k}</dt>
                    <dd className="sm:col-span-2 font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Detailed specifications were not returned by the provider for this listing.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Product Identifiers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              ["Internal ID", product.id],
              ["Brand", product.brand],
              ["Model", product.model || "—"],
              ["Variant Key", product.variantSignature],
              ["ASIN", product.identifiers.asin || "—"],
              ["EAN / GTIN", product.identifiers.ean || product.identifiers.gtin || "—"],
              ["FSN", product.identifiers.fsn || "—"],
              ["Sources", product.sourceProviders.join(", ")],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center justify-between gap-2 border-b border-border/60 py-1.5 last:border-0">
                <span className="text-muted-foreground">{label}</span>
                <span className="truncate font-mono text-xs">{val}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* Similar / Related Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold tracking-tight">
            Similar & Related Products
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
