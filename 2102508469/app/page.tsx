import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  GitCompareArrows,
  Headphones,
  Laptop,
  LineChart,
  Monitor,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Tag,
  TrendingDown,
  Tv,
  Watch,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProductCard } from "@/components/products/product-card";
import {
  getPopularCategories,
  getSuggestedSearchQueries,
  searchProductsCatalog,
} from "@/lib/services/product-service";

export const dynamic = "force-dynamic";

const CATEGORY_ICONS = {
  smartphones: Smartphone,
  laptops: Laptop,
  headphones: Headphones,
  monitors: Monitor,
  tablets: Tablet,
  smartwatches: Watch,
  cameras: Camera,
  appliances: Tv,
} as const;

export default async function HomePage() {
  const [trendingRes, dealsRes, recentRes] = await Promise.all([
    searchProductsCatalog({ query: "", sort: "popularity", limit: 4 }),
    searchProductsCatalog({ query: "", sort: "discount", limit: 4 }),
    searchProductsCatalog({ query: "", sort: "newest", limit: 4 }),
  ]);

  const categories = getPopularCategories();
  const popularQueries = getSuggestedSearchQueries();

  return (
    <div className="bg-white pb-20 text-gray-900 dark:bg-background dark:text-foreground">
      {/* Clean White Hero Section */}
      <section className="border-b border-border bg-white dark:bg-card">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
              <DataSourceIndicator
                mode={
                  trendingRes.activeProviders.length > 0
                    ? trendingRes.products.length > 0
                      ? trendingRes.dataMode
                      : "live"
                    : "unconfigured"
                }
                providers={trendingRes.activeProviders}
                compact
              />
              {trendingRes.activeProviders.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-background dark:text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Live Indian marketplace discovery active
                </span>
              )}
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-5xl dark:text-foreground">
              Compare Real Marketplace Prices Before You Buy
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-muted-foreground">
              PriceWise retrieves live Indian marketplace listings, enforces exact
              variant matching, compares technical specifications side by side, and
              delivers grounded AI buying advice.
            </p>

            {/* Large Central Search Bar */}
            <form
              action="/search"
              method="GET"
              className="mx-auto mt-8 flex max-w-2xl flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  name="q"
                  placeholder="Search Apple iPhone 16 128GB, MacBook Air M3, Sony WH-1000XM5..."
                  className="h-12 w-full rounded-xl border border-border bg-slate-50 pl-11 pr-4 text-sm text-gray-900 placeholder:text-slate-400 shadow-2xs outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 dark:bg-background dark:text-foreground"
                />
              </div>
              <Button type="submit" size="lg" variant="emerald" className="h-12 px-7">
                Search Live Prices
              </Button>
            </form>

            {/* Popular Searches */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium text-slate-500">
                Popular searches:
              </span>
              {popularQueries.map((q) => (
                <Link
                  key={q}
                  href={`/search?q=${encodeURIComponent(q)}`}
                  className="rounded-full border border-border bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-emerald-600 hover:text-emerald-700 dark:bg-card dark:text-muted-foreground"
                >
                  {q}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Popular Categories */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Shop by Category</h2>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">
              Category-aware technical comparison and verified retailer pricing
            </p>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/search">
              Browse all <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {categories.map((cat) => {
            const Icon =
              CATEGORY_ICONS[cat.slug as keyof typeof CATEGORY_ICONS] ?? Tag;
            return (
              <Link
                key={cat.slug}
                href={`/search?category=${encodeURIComponent(cat.slug)}`}
                className="group flex flex-col justify-between rounded-xl border border-border bg-slate-50/70 p-4 transition hover:border-emerald-600 hover:bg-white hover:shadow-xs dark:bg-card"
              >
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white text-emerald-600 group-hover:border-emerald-200 group-hover:bg-emerald-50 dark:bg-background">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900 group-hover:text-emerald-700 dark:text-foreground">
                    {cat.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                    {cat.countLabel}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trending Products */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight">Trending Products</h2>
              <Badge variant={trendingRes.dataMode === "live" ? "success" : trendingRes.dataMode === "mixed" ? "info" : "warning"}>
                {trendingRes.dataMode === "live"
                  ? "Live"
                  : trendingRes.dataMode === "mixed"
                    ? "Cached"
                    : "Provider Required"}
              </Badge>
            </div>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">
              Most compared products across Indian marketplaces
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/search?sort=popularity">View more</Link>
          </Button>
        </div>

        {trendingRes.products.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trendingRes.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <Card className="border-dashed p-8 text-center text-sm text-slate-500">
            Search any product above to fetch verified live Indian marketplace offers.
          </Card>
        )}
      </section>

      {/* Best Verified Deals */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Best Verified Deals</h2>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">
              Discounts computed strictly from verified original and current offers
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/deals">All Deals</Link>
          </Button>
        </div>

        {dealsRes.products.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dealsRes.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <Card className="border-dashed p-8 text-center text-sm text-slate-500">
            No discounted listings cached yet. Search products to populate live deals.
          </Card>
        )}
      </section>

      {/* Product Comparison & Price History Showcase */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="bg-slate-50/70 p-6 dark:bg-card">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <GitCompareArrows className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold">Exact Variant-Safe Comparison</h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                  PriceWise enforces strict product identity rules—matching GTIN, EAN,
                  ASIN, brand, model, storage, RAM, and GPU tier so a 128GB phone or
                  RTX 4050 laptop is never confused with a higher-tier variant.
                </p>
                <div className="pt-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/compare">Open Side-by-Side Compare</Link>
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card className="bg-slate-50/70 p-6 dark:bg-card">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <LineChart className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold">Real Timestamped Price History</h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                  Track lowest, highest, and average prices built exclusively from
                  timestamped live provider snapshots. We never fabricate historical
                  charts or hide unknown shipping charges.
                </p>
                <div className="pt-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/alerts">Configure Price Alerts</Link>
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Recently Indexed */}
      {recentRes.products.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Recently Indexed</h2>
              <p className="text-sm text-slate-600 dark:text-muted-foreground">
                Latest verified variants and multi-retailer listings
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/search?sort=newest">Explore newest</Link>
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentRes.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* How PriceWise Works */}
      <section className="mt-16 border-y border-border bg-slate-50 py-14 dark:bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight">
              How PriceWise Works
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-muted-foreground">
              Engineered for transparent pricing, strict variant isolation, and zero
              fabricated offers.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-4">
            {[
              {
                icon: Search,
                title: "1. Live Discovery",
                desc: "Searches Google Shopping India (gl=in) and authorized marketplace adapters for INR listings.",
              },
              {
                icon: GitCompareArrows,
                title: "2. Variant Verification",
                desc: "Validates price, currency, retailer URL, and variant specs to block mismatched accessories or SKUs.",
              },
              {
                icon: TrendingDown,
                title: "3. Total Cost Clarity",
                desc: "Displays shipping separately when known—never assuming unknown shipping is ₹0.",
              },
              {
                icon: Sparkles,
                title: "4. Grounded AI Advice",
                desc: "Gemini AI evaluates specs for your budget and workflow using retrieved catalog data only.",
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.title} className="bg-white dark:bg-background">
                  <CardHeader>
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <CardTitle className="text-base">{step.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-slate-600 dark:text-muted-foreground">
                      {step.desc}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* AI Buying Assistant Promotion */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="grid gap-8 rounded-2xl border border-border bg-white p-8 shadow-xs lg:grid-cols-2 lg:items-center dark:bg-card">
          <div className="space-y-4">
            <Badge variant="success">AI Buying Assistant</Badge>
            <h2 className="text-2xl font-bold tracking-tight">
              Make Smarter Purchasing Decisions in Seconds
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Extracts your INR budget, workflow (coding, ML, studying, gaming),
                  and preferred brands automatically.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Set target price alerts and receive in-app or Resend email alerts
                  when verified offers drop.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Tag className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Visit real Indian retailer listings directly with zero fake checkouts.
                </span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-slate-50 p-6 dark:bg-background">
            <h3 className="text-lg font-semibold">
              Not sure which laptop, phone, or headphone to buy?
            </h3>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">
              Ask the PriceWise AI Assistant—every recommendation cites real retrieved
              prices and retailer links.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Button variant="emerald" asChild>
                <Link href="/assistant">
                  <Sparkles className="h-4 w-4" />
                  Launch AI Assistant
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/search">Explore Products</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
