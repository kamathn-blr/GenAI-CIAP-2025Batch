"use client";

import * as React from "react";
import { AlertTriangle, ExternalLink, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PriceStatusBadge } from "@/components/products/price-status-badge";
import type { RetailerOffer } from "@/lib/types/product";
import { formatPrice, formatRelativeTime, safeExternalUrl } from "@/lib/utils";

function formatAvailability(status: RetailerOffer["availability"]) {
  switch (status) {
    case "in_stock":
      return <Badge variant="success">In Stock</Badge>;
    case "limited":
      return <Badge variant="warning">Limited Stock</Badge>;
    case "out_of_stock":
      return <Badge variant="destructive">Confirmed Unavailable</Badge>;
    case "preorder":
      return <Badge variant="info">Pre-order</Badge>;
    default:
      return <Badge variant="secondary">Not Checked / Verify at Store</Badge>;
  }
}

export function RetailerTable({ offers }: { offers: RetailerOffer[] }) {
  const [sortBy, setSortBy] = React.useState<"lowest_price" | "retailer">(
    "lowest_price"
  );
  const [retailerFilter, setRetailerFilter] = React.useState<string>("all");
  const [showUnavailable, setShowUnavailable] = React.useState<boolean>(true);

  const distinctRetailers = React.useMemo(
    () =>
      Array.from(
        new Map(offers.map((o) => [o.retailerSlug, o.retailerName])).entries()
      ),
    [offers]
  );

  const filteredAndSorted = React.useMemo(() => {
    let list = [...offers];
    if (retailerFilter !== "all") {
      list = list.filter((o) => o.retailerSlug === retailerFilter);
    }
    if (!showUnavailable) {
      list = list.filter((o) => o.availability !== "out_of_stock");
    }

    list.sort((a, b) => {
      if (sortBy === "retailer") {
        return a.retailerName.localeCompare(b.retailerName);
      }
      // Suspicious outliers & unverified matches sort below verified offers
      const aPenalty = a.suspiciousOutlier || a.uncertainMatch ? 1 : 0;
      const bPenalty = b.suspiciousOutlier || b.uncertainMatch ? 1 : 0;
      if (aPenalty !== bPenalty) return aPenalty - bPenalty;

      const aCost = a.estimatedTotal ?? a.currentPrice ?? Number.MAX_SAFE_INTEGER;
      const bCost = b.estimatedTotal ?? b.currentPrice ?? Number.MAX_SAFE_INTEGER;
      return aCost - bCost;
    });

    return list;
  }, [offers, retailerFilter, showUnavailable, sortBy]);

  if (offers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm text-slate-600 dark:bg-card dark:text-muted-foreground">
        No verified retailer offers are currently available for this exact variant.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-slate-50/80 p-3 dark:bg-card">
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "lowest_price" | "retailer")
            }
            className="h-8 w-48 bg-white text-xs"
            aria-label="Sort offers"
          >
            <option value="lowest_price">Sort: Lowest Verified Price</option>
            <option value="retailer">Sort: Retailer (A–Z)</option>
          </NativeSelect>

          <NativeSelect
            value={retailerFilter}
            onChange={(e) => setRetailerFilter(e.target.value)}
            className="h-8 w-44 bg-white text-xs"
            aria-label="Filter by retailer"
          >
            <option value="all">All Retailers ({distinctRetailers.length})</option>
            {distinctRetailers.map(([slug, name]) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </NativeSelect>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-muted-foreground">
          <Switch
            checked={showUnavailable}
            onCheckedChange={setShowUnavailable}
          />
          <span>Show confirmed unavailable</span>
        </label>
      </div>

      {/* Comparison Table */}
      <div className="rounded-xl border border-border bg-white dark:bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/70 dark:bg-secondary/40">
              <TableHead>Retailer & Source</TableHead>
              <TableHead>Product Price</TableHead>
              <TableHead>Original</TableHead>
              <TableHead>Discount</TableHead>
              <TableHead>Shipping</TableHead>
              <TableHead>Estimated Total</TableHead>
              <TableHead>Availability</TableHead>
              <TableHead>Checked</TableHead>
              <TableHead className="text-right">Store</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredAndSorted.map((offer, idx) => {
              const visitUrl = safeExternalUrl(
                offer.affiliateUrl || offer.productUrl
              );
              const isBest =
                idx === 0 &&
                offer.currentPrice !== null &&
                !offer.suspiciousOutlier &&
                !offer.uncertainMatch;

              return (
                <TableRow
                  key={offer.id}
                  className={isBest ? "bg-emerald-50/40 dark:bg-emerald-950/10" : ""}
                >
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-gray-900 dark:text-foreground">
                          {offer.retailerName}
                        </span>
                        {isBest && <Badge variant="success">Best Verified Offer</Badge>}
                        {offer.suspiciousOutlier && (
                          <Badge variant="destructive">Outlier Excluded</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PriceStatusBadge
                          status={offer.priceStatus}
                          isDemo={offer.isDemo}
                          freshnessLabel={offer.freshnessLabel}
                        />
                        <span className="text-[11px] text-slate-500">
                          via {offer.sourceProvider}
                        </span>
                        {offer.uncertainMatch && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400"
                            title="Possible match with moderate confidence — verify exact variant on retailer site"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Unverified match
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold text-gray-900 dark:text-foreground">
                    {formatPrice(offer.currentPrice, offer.currency)}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {offer.originalPrice ? (
                      <span className="line-through">
                        {formatPrice(offer.originalPrice, offer.currency)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {offer.discountPercent && offer.discountPercent > 0 ? (
                      <Badge variant="success">{offer.discountPercent}% off</Badge>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {offer.shippingCost === null ? (
                      <span className="text-xs text-slate-500">
                        Unknown (verify at checkout)
                      </span>
                    ) : offer.shippingCost === 0 ? (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Free
                      </span>
                    ) : (
                      formatPrice(offer.shippingCost, offer.currency)
                    )}
                  </TableCell>
                  <TableCell className="font-semibold">
                    {offer.estimatedTotal !== null ? (
                      formatPrice(offer.estimatedTotal, offer.currency)
                    ) : (
                      <span className="text-xs font-normal text-slate-500">
                        Cannot confirm (shipping unknown)
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{formatAvailability(offer.availability)}</TableCell>
                  <TableCell className="text-xs text-slate-500">
                    {formatRelativeTime(offer.lastFetchedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    {visitUrl ? (
                      <Button
                        size="sm"
                        variant={isBest ? "emerald" : "outline"}
                        asChild
                      >
                        <a
                          href={visitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Visit Store
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Unavailable</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Honest Price Accuracy Disclaimer */}
      <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Displayed prices reflect the latest verified provider response at the
          timestamp shown. Final checkout price may vary due to delivery pin code,
          stock availability, bank/card offers, taxes, or shipping charges.
        </span>
      </p>
    </div>
  );
}
