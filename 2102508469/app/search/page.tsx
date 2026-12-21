"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Filter, Search as SearchIcon, SlidersHorizontal, X } from "lucide-react";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/products/product-card";
import type { SearchResponse } from "@/lib/types/product";

const RECENT_SEARCHES_KEY = "pricewise_recent_searches_v1";

function SearchPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [query, setQuery] = React.useState(searchParams.get("q") || "");
  const [category, setCategory] = React.useState(
    searchParams.get("category") || "all"
  );
  const [brand, setBrand] = React.useState(searchParams.get("brand") || "all");
  const [retailer, setRetailer] = React.useState(
    searchParams.get("retailer") || "all"
  );
  const [minPrice, setMinPrice] = React.useState(
    searchParams.get("minPrice") || ""
  );
  const [maxPrice, setMaxPrice] = React.useState(
    searchParams.get("maxPrice") || ""
  );
  const [minRating, setMinRating] = React.useState(
    searchParams.get("minRating") || ""
  );
  const [minDiscount, setMinDiscount] = React.useState(
    searchParams.get("minDiscount") || ""
  );
  const [availability, setAvailability] = React.useState(
    searchParams.get("availability") || "all"
  );
  const [sort, setSort] = React.useState(
    searchParams.get("sort") || "relevance"
  );
  const [page, setPage] = React.useState(
    Number.parseInt(searchParams.get("page") || "1", 10) || 1
  );

  const [data, setData] = React.useState<SearchResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [showMobileFilters, setShowMobileFilters] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
        if (saved) setRecentSearches(JSON.parse(saved));
      } catch {
        // Ignore
      }
      setQuery(searchParams.get("q") || "");
      setCategory(searchParams.get("category") || "all");
      setSort(searchParams.get("sort") || "relevance");
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const fetchResults = React.useCallback(async () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    if (brand !== "all") params.set("brand", brand);
    if (retailer !== "all") params.set("retailer", retailer);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minRating) params.set("minRating", minRating);
    if (minDiscount) params.set("minDiscount", minDiscount);
    if (availability !== "all") params.set("availability", availability);
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    params.set("limit", "12");

    try {
      const res = await fetch(`/api/products/search?${params.toString()}`);
      const json = (await res.json()) as SearchResponse;
      setData(json);

      if (query.trim()) {
        setRecentSearches((prev) => {
          const next = [
            query.trim(),
            ...prev.filter((x) => x.toLowerCase() !== query.trim().toLowerCase()),
          ].slice(0, 6);
          try {
            localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [
    query,
    category,
    brand,
    retailer,
    minPrice,
    maxPrice,
    minRating,
    minDiscount,
    availability,
    sort,
    page,
  ]);

  // Debounced live search
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      void fetchResults();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchResults]);

  const resetFilters = () => {
    setCategory("all");
    setBrand("all");
    setRetailer("all");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("");
    setMinDiscount("");
    setAvailability("all");
    setSort("relevance");
    setPage(1);
    router.replace("/search");
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  const filterPanel = (
    <div className="space-y-5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Filter className="h-4 w-4" />
          Filters
        </span>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
        >
          Reset all
        </button>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-category">Category</Label>
        <NativeSelect
          id="filter-category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Categories</option>
          {(data?.facets.categories ?? []).map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-brand">Brand</Label>
        <NativeSelect
          id="filter-brand"
          value={brand}
          onChange={(e) => {
            setBrand(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Brands</option>
          {(data?.facets.brands ?? []).map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-1.5">
        <Label>Price Range (₹)</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="number"
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-retailer">Retailer</Label>
        <NativeSelect
          id="filter-retailer"
          value={retailer}
          onChange={(e) => {
            setRetailer(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Retailers</option>
          {(data?.facets.retailers ?? []).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-rating">Minimum Rating</Label>
        <NativeSelect
          id="filter-rating"
          value={minRating}
          onChange={(e) => {
            setMinRating(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any Rating</option>
          <option value="4.5">4.5★ & above</option>
          <option value="4">4.0★ & above</option>
          <option value="3.5">3.5★ & above</option>
        </NativeSelect>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-discount">Minimum Discount</Label>
        <NativeSelect
          id="filter-discount"
          value={minDiscount}
          onChange={(e) => {
            setMinDiscount(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any Discount</option>
          <option value="10">10% or more</option>
          <option value="20">20% or more</option>
          <option value="30">30% or more</option>
        </NativeSelect>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-availability">Availability</Label>
        <NativeSelect
          id="filter-availability"
          value={availability}
          onChange={(e) => {
            setAvailability(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Statuses</option>
          <option value="in_stock">In Stock</option>
          <option value="limited">Limited Stock</option>
        </NativeSelect>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Search Header */}
      <div className="mb-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Product Search</h1>
            <p className="text-sm text-muted-foreground">
              Search by product name, brand, model, or category across connected providers
            </p>
          </div>
          {data && (
            <DataSourceIndicator
              mode={data.dataMode}
              providers={data.activeProviders}
              compact
            />
          )}
        </div>
        {data && (
          <DataSourceIndicator
            mode={data.dataMode}
            providers={data.activeProviders}
          />
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search products, e.g. iPhone 16 256GB, RTX 4050 laptop, ANC headphones..."
              className="h-10 pl-9 pr-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <NativeSelect
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-48"
              aria-label="Sort results"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
              <option value="discount">Biggest Discount</option>
              <option value="popularity">Popularity</option>
              <option value="newest">Newest Indexed</option>
            </NativeSelect>

            <Button
              variant="outline"
              className="lg:hidden"
              onClick={() => setShowMobileFilters((p) => !p)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
            </Button>
          </div>
        </div>

        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Recent:</span>
            {recentSearches.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setQuery(item);
                  setPage(1);
                }}
                className="rounded-full border border-border bg-card px-2.5 py-0.5 hover:border-ring cursor-pointer"
              >
                {item}
              </button>
            ))}
          </div>
        )}

        {data?.warnings && data.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            {data.warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className={showMobileFilters ? "block" : "hidden lg:block"}>
          {filterPanel}
        </aside>

        <div className="space-y-6">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="space-y-3 rounded-xl border border-border bg-card p-4"
                >
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-6 w-1/3" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          ) : data && data.products.length > 0 ? (
            <>
              <p className="text-xs text-muted-foreground">
                Showing {data.products.length} of {data.total} matching products
              </p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
              <p className="text-base font-semibold">No matching products found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try clearing some filters or searching for another model or brand.
              </p>
              <Button variant="outline" className="mt-4" onClick={resetFilters}>
                Reset Filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <Skeleton className="h-10 w-64" />
        </div>
      }
    >
      <SearchPageInner />
    </React.Suspense>
  );
}
