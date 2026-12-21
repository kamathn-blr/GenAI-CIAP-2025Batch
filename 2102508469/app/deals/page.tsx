import Link from "next/link";
import { Tag } from "lucide-react";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { ProductCard } from "@/components/products/product-card";
import { getDealsCatalog, getPopularCategories } from "@/lib/services/product-service";

export const dynamic = "force-dynamic";

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; retailer?: string }>;
}) {
  const sp = await searchParams;
  const { deals, dataMode, warnings } = await getDealsCatalog(sp.category);
  const categories = getPopularCategories();

  const filteredDeals = sp.retailer
    ? deals.filter((d) =>
        d.offers.some(
          (o) =>
            o.retailerSlug.toLowerCase() === sp.retailer!.toLowerCase() ||
            o.retailerName.toLowerCase() === sp.retailer!.toLowerCase()
        )
      )
    : deals;

  const retailers = Array.from(
    new Set(deals.flatMap((d) => d.offers.map((o) => o.retailerName)))
  ).sort();

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Tag className="h-6 w-6 text-emerald-600" />
            Verified Deals & Price Drops
          </h1>
          <p className="text-sm text-muted-foreground">
            Only genuine discounts computed from verified original vs current retailer offers.
          </p>
        </div>
        <DataSourceIndicator mode={dataMode} compact />
      </div>

      <DataSourceIndicator mode={dataMode} />

      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}

      {/* Category & Retailer Pills */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Category:</span>
          <Link
            href="/deals"
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              !sp.category
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:border-ring"
            }`}
          >
            All
          </Link>
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/deals?category=${encodeURIComponent(c.slug)}`}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                sp.category === c.slug
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-ring"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </div>

        {retailers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Retailer:</span>
            <Link
              href={sp.category ? `/deals?category=${sp.category}` : "/deals"}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                !sp.retailer
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-border bg-card hover:border-ring"
              }`}
            >
              All Retailers
            </Link>
            {retailers.map((r) => (
              <Link
                key={r}
                href={`/deals?${new URLSearchParams({
                  ...(sp.category ? { category: sp.category } : {}),
                  retailer: r,
                }).toString()}`}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  sp.retailer === r
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-card hover:border-ring"
                }`}
              >
                {r}
              </Link>
            ))}
          </div>
        )}
      </div>

      {filteredDeals.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredDeals.map((deal) => (
            <ProductCard key={deal.id} product={deal} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
          No verified discounts found for the selected filter.
        </div>
      )}
    </div>
  );
}
