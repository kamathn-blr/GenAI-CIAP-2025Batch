"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Plus,
  Star,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCompare } from "@/components/providers/compare-context";
import type {
  NormalizedProduct,
  ProductComparisonResult,
} from "@/lib/types/product";
import { formatPrice, safeExternalUrl } from "@/lib/utils";

function ComparePageInner() {
  const searchParams = useSearchParams();
  const { items, addToCompare, removeFromCompare } = useCompare();

  const [catalogOptions, setCatalogOptions] = React.useState<NormalizedProduct[]>([]);
  const [result, setResult] = React.useState<ProductComparisonResult | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string>("");
  const [saving, setSaving] = React.useState(false);

  const idsFromUrl = React.useMemo(() => {
    const raw = searchParams.get("ids");
    if (!raw) return [];
    return raw
      .split(",")
      .map((s) => decodeURIComponent(s.trim()))
      .filter(Boolean)
      .slice(0, 4);
  }, [searchParams]);

  const activeIds = React.useMemo(() => {
    if (items.length > 0) return items.map((i) => i.id);
    if (idsFromUrl.length > 0) return idsFromUrl;
    if (catalogOptions.length >= 2) {
      return catalogOptions.slice(0, 2).map((p) => p.id);
    }
    return [];
  }, [items, idsFromUrl, catalogOptions]);

  const activeKey = activeIds.join(",");
  const loading = loadedKey !== activeKey;

  React.useEffect(() => {
    fetch("/api/products?limit=20")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.products)) {
          setCatalogOptions(data.products);
        }
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    if (activeIds.length === 0) {
      Promise.resolve().then(() => {
        setResult(null);
        setLoadedKey("");
      });
      return;
    }
    let active = true;
    fetch("/api/products/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: activeIds }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedKey(activeKey);
      });
    return () => {
      active = false;
    };
  }, [activeIds, activeKey]);

  const handleSaveComparison = async () => {
    if (!result || result.products.length < 2) return;
    setSaving(true);
    try {
      const title = result.products.map((p) => p.model || p.name).join(" vs ");
      const res = await fetch("/api/comparisons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.slice(0, 120),
          productIds: result.products.map((p) => p.id),
        }),
      });
      if (res.status === 401) {
        toast.error("Sign in to save comparisons to your dashboard.");
        return;
      }
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Could not save comparison.");
        return;
      }
      toast.success("Comparison saved to your dashboard!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <GitCompareArrows className="h-6 w-6 text-emerald-600" />
            Category-Aware Product Comparison
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare up to 4 products side by side with automatic spec winners,
            difference highlighting, and value analysis.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveComparison}
            disabled={saving || !result || result.products.length < 2}
          >
            <Bookmark className="h-4 w-4" />
            {saving ? "Saving..." : "Save Comparison"}
          </Button>
          <Button variant="default" size="sm" asChild>
            <Link href="/search">Browse Products</Link>
          </Button>
        </div>
      </div>

      {/* Quick Product Picker */}
      {catalogOptions.length > 0 && (
        <Card className="p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Add or Toggle Products in Comparison (Max 4)
          </p>
          <div className="flex flex-wrap gap-2">
            {catalogOptions.slice(0, 10).map((prod) => {
              const selected = activeIds.includes(prod.id);
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => addToCompare(prod)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    selected
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-border bg-background hover:border-ring"
                  }`}
                >
                  {selected ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {prod.name}
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : result && result.products.length > 0 ? (
        <>
          <DataSourceIndicator
            mode={
              result.products.every((p) => p.priceStatus === "verified_live")
                ? "live"
                : result.products.some(
                      (p) =>
                        p.priceStatus === "verified_live" ||
                        p.priceStatus === "cached"
                    )
                  ? "mixed"
                  : "unconfigured"
            }
            providers={Array.from(
              new Set(result.products.flatMap((p) => p.sourceProviders))
            ).filter((p) => p !== "demo")}
          />
          {result.warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {result.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            </div>
          )}

          {/* Side-by-side Table */}
          <div className="rounded-xl border border-border bg-white shadow-2xs dark:bg-card">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white dark:bg-card">
                <TableRow>
                  <TableHead className="w-48 bg-slate-50/80 dark:bg-secondary/40">
                    Specification
                  </TableHead>
                  {result.products.map((p, idx) => (
                    <TableHead
                      key={p.id}
                      className="min-w-[220px] bg-white align-top dark:bg-card"
                    >
                      <div className="space-y-2 py-2 normal-case tracking-normal">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/products/${encodeURIComponent(p.id)}`}
                            className="font-semibold text-gray-900 hover:text-emerald-700 hover:underline dark:text-foreground"
                          >
                            {p.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeFromCompare(p.id)}
                            className="text-slate-400 hover:text-gray-900 cursor-pointer dark:hover:text-foreground"
                            aria-label={`Remove ${p.name}`}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {p.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="h-28 w-full rounded-lg border border-border bg-slate-50 object-contain p-2 dark:bg-muted/40"
                          />
                        )}

                        <div className="flex flex-wrap gap-1">
                          {result.bestValueIndex === idx && (
                            <Badge variant="success">
                              <Award className="h-3 w-3" /> Best Value
                            </Badge>
                          )}
                          {result.bestPriceIndex === idx && (
                            <Badge variant="success">Lowest Price</Badge>
                          )}
                          {result.bestSpecsIndex === idx && (
                            <Badge variant="info">Top Specs</Badge>
                          )}
                          {result.bestRatingIndex === idx && (
                            <Badge variant="secondary">Top Rated</Badge>
                          )}
                        </div>
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium text-slate-600 dark:text-muted-foreground">
                    Brand
                  </TableCell>
                  {result.products.map((p) => (
                    <TableCell key={p.id} className="font-medium">
                      {p.brand}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-slate-600 dark:text-muted-foreground">
                    Best Verified Price
                  </TableCell>
                  {result.products.map((p, idx) => (
                    <TableCell
                      key={p.id}
                      className={
                        result.bestPriceIndex === idx
                          ? "bg-emerald-50/70 font-bold text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400"
                          : "font-semibold"
                      }
                    >
                      {formatPrice(p.bestPrice, p.currency)}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-slate-600 dark:text-muted-foreground">
                    Best Retailer & Link
                  </TableCell>
                  {result.products.map((p) => {
                    const topUrl = safeExternalUrl(
                      p.offers[0]?.affiliateUrl || p.offers[0]?.productUrl
                    );
                    return (
                      <TableCell key={p.id}>
                        <div className="flex flex-col gap-1.5">
                          <span>{p.lowestPriceRetailer || "—"}</span>
                          {topUrl && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="w-fit h-7 text-xs"
                              asChild
                            >
                              <a
                                href={topUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Visit Store
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    );
                  })}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-muted-foreground">
                    User Rating
                  </TableCell>
                  {result.products.map((p, idx) => (
                    <TableCell
                      key={p.id}
                      className={
                        result.bestRatingIndex === idx ? "font-bold" : ""
                      }
                    >
                      {p.rating !== null ? (
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {p.rating.toFixed(1)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-muted-foreground">
                    Availability
                  </TableCell>
                  {result.products.map((p) => (
                    <TableCell key={p.id}>
                      {p.offers[0]?.availability === "in_stock"
                        ? "In Stock"
                        : p.offers[0]?.availability || "Unknown"}
                    </TableCell>
                  ))}
                </TableRow>

                {result.rows.map((row) => (
                  <TableRow
                    key={row.key}
                    className={
                      row.hasDifference ? "bg-amber-50/40 dark:bg-amber-950/10" : ""
                    }
                  >
                    <TableCell className="font-medium text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <span>{row.label}</span>
                        {row.hasDifference && (
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Differs across products" />
                        )}
                      </div>
                    </TableCell>
                    {row.values.map((val, idx) => (
                      <TableCell
                        key={idx}
                        className={
                          row.winnerIndex === idx
                            ? "bg-emerald-50/70 font-semibold text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400"
                            : ""
                        }
                      >
                        {val || "—"}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Advantages & Disadvantages */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {result.products.map((p, idx) => {
              const insight = result.insights[idx];
              return (
                <Card key={p.id}>
                  <CardHeader>
                    <CardTitle className="line-clamp-2 text-sm">
                      {p.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Advantages
                      </p>
                      {(insight?.advantages ?? []).length > 0 ? (
                        insight.advantages.map((adv, i) => (
                          <p key={i} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{adv}</span>
                          </p>
                        ))
                      ) : (
                        <p className="text-muted-foreground">Standard offering</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-semibold text-rose-600 dark:text-rose-400">
                        Trade-offs
                      </p>
                      {(insight?.disadvantages ?? []).length > 0 ? (
                        insight.disadvantages.map((dis, i) => (
                          <p key={i} className="flex items-start gap-1.5">
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                            <span>{dis}</span>
                          </p>
                        ))
                      ) : (
                        <p className="text-muted-foreground">
                          No major disadvantages flagged
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="font-medium">No products selected for comparison</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Click &ldquo;Compare&rdquo; on any product card to add up to 4 items.
          </p>
        </div>
      )}
    </div>
  );
}

export default function ComparePage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <ComparePageInner />
    </React.Suspense>
  );
}
