"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  GitCompareArrows,
  Grid2X2,
  Heart,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Tag,
  TrendingDown,
  User,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { useCompare } from "@/components/providers/compare-context";
import { createClient } from "@/lib/supabase/client";
import { cn, formatPrice } from "@/lib/utils";

const RECENT_SEARCHES_KEY = "pricewise_recent_searches_v1";

const POPULAR_SEARCHES = [
  "Apple iPhone 16 128GB",
  "Samsung Galaxy S25",
  "OnePlus 13R 256GB",
  "MacBook Air M3",
  "Sony WH-1000XM5",
  "Laptop under 80000",
];

const CATEGORIES = [
  { slug: "smartphones", name: "Smartphones", subtitle: "5G & Flagships" },
  { slug: "laptops", name: "Laptops", subtitle: "Coding & Gaming" },
  { slug: "headphones", name: "Headphones", subtitle: "ANC & Studio" },
  { slug: "monitors", name: "Monitors", subtitle: "QHD & 4K" },
  { slug: "tablets", name: "Tablets", subtitle: "iPads & Android" },
  { slug: "smartwatches", name: "Smartwatches", subtitle: "Wearables" },
  { slug: "cameras", name: "Cameras", subtitle: "Mirrorless" },
  { slug: "appliances", name: "Appliances", subtitle: "Smart Home" },
];

interface SuggestionProduct {
  id: string;
  name: string;
  brand: string;
  bestPrice: number | null;
  imageUrl: string | null;
}

function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function persistRecentSearch(q: string) {
  if (typeof window === "undefined" || !q.trim()) return;
  try {
    const existing = readRecentSearches().filter(
      (item) => item.toLowerCase() !== q.trim().toLowerCase()
    );
    window.localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify([q.trim(), ...existing].slice(0, 5))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function Navbar({
  initialUserEmail,
  activeProviders = [],
}: {
  initialUserEmail: string | null;
  activeProviders?: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { items: compareItems } = useCompare();

  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const [query, setQuery] = React.useState("");
  const [showSuggestions, setShowSuggestions] = React.useState(false);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [liveResults, setLiveResults] = React.useState<SuggestionProduct[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = React.useState(false);

  const [categoriesOpen, setCategoriesOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [loggedOut, setLoggedOut] = React.useState(false);

  const searchContainerRef = React.useRef<HTMLDivElement | null>(null);
  const categoriesRef = React.useRef<HTMLDivElement | null>(null);
  const profileRef = React.useRef<HTMLDivElement | null>(null);

  const userEmail = loggedOut ? null : initialUserEmail;
  const userInitial = userEmail ? userEmail.charAt(0).toUpperCase() : "U";

  // Close menus on outside click or Escape
  React.useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setShowSuggestions(false);
      }
      if (categoriesRef.current && !categoriesRef.current.contains(target)) {
        setCategoriesOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSuggestions(false);
        setCategoriesOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Debounced suggestion lookup against cached/live backend search
  React.useEffect(() => {
    const trimmed = query.trim();
    if (!showSuggestions || trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await fetch(
          `/api/products/search?q=${encodeURIComponent(trimmed)}&limit=4`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { products?: SuggestionProduct[] };
          setLiveResults((data.products ?? []).slice(0, 4));
        }
      } catch {
        // Ignore aborts/transient network errors while typing
      } finally {
        setLoadingSuggestions(false);
      }
    }, 320);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, showSuggestions]);

  const handleSearchFocus = () => {
    setRecentSearches(readRecentSearches());
    setShowSuggestions(true);
  };

  const navigateSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    setShowSuggestions(false);
    setMobileOpen(false);
    if (trimmed) {
      persistRecentSearch(trimmed);
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateSearch(query);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setLoggedOut(true);
    setProfileOpen(false);
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  };

  const filteredPopular = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return POPULAR_SEARCHES;
    return POPULAR_SEARCHES.filter((s) => s.toLowerCase().includes(q));
  }, [query]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur-md dark:bg-card/95">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* LEFT: PriceWise Logo */}
        <div className="flex shrink-0 items-center">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-foreground"
            onClick={() => setMobileOpen(false)}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <TrendingDown className="h-4.5 w-4.5" />
            </span>
            <span className="text-base font-bold tracking-tight sm:text-lg">
              Price<span className="text-emerald-600">Wise</span>
            </span>
          </Link>
        </div>

        {/* CENTER: Wide Search Bar + Categories Dropdown + Deals + Compare */}
        <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
          <div
            ref={searchContainerRef}
            className="relative w-full min-w-[260px] max-w-md xl:max-w-lg"
          >
            <form onSubmit={handleSearchSubmit}>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setQuery(nextVal);
                    if (nextVal.trim().length < 2) {
                      setLiveResults([]);
                    }
                    setShowSuggestions(true);
                  }}
                  onFocus={handleSearchFocus}
                  placeholder="Search smartphones, laptops, headphones..."
                  aria-label="Global product search"
                  className="h-9 w-full rounded-full border border-border bg-slate-50 pl-9 pr-9 text-sm text-gray-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:bg-background dark:text-foreground"
                />
                {loadingSuggestions ? (
                  <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-emerald-600" />
                ) : query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setLiveResults([]);
                    }}
                    className="absolute right-2.5 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-gray-700 dark:hover:bg-secondary cursor-pointer"
                    aria-label="Clear search query"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </form>

            {showSuggestions && (
              <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-xl border border-border bg-white shadow-lg dark:bg-card">
                {liveResults.length > 0 && query.trim().length >= 2 && (
                  <div className="border-b border-border p-1.5">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Matching Products
                    </div>
                    {liveResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`/products/${encodeURIComponent(item.id)}`}
                        onClick={() => setShowSuggestions(false)}
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-50 dark:hover:bg-secondary"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {item.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.brand}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-emerald-600">
                          {formatPrice(item.bestPrice)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}

                {recentSearches.length > 0 && !query.trim() && (
                  <div className="border-b border-border p-1.5">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Recent Searches
                    </div>
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          navigateSearch(item);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="truncate">{item}</span>
                      </button>
                    ))}
                  </div>
                )}

                {filteredPopular.length > 0 && (
                  <div className="p-1.5">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Popular Searches
                    </div>
                    {filteredPopular.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          navigateSearch(item);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex shrink-0 items-center gap-0.5"
          >
            {/* Categories Dropdown */}
            <div ref={categoriesRef} className="relative">
              <button
                type="button"
                onClick={() => setCategoriesOpen((prev) => !prev)}
                aria-expanded={categoriesOpen}
                className={cn(
                  "flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                  categoriesOpen || pathname.startsWith("/search")
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
                )}
              >
                <Grid2X2 className="h-3.5 w-3.5" />
                <span>Categories</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform",
                    categoriesOpen && "rotate-180"
                  )}
                />
              </button>

              {categoriesOpen && (
                <div className="absolute left-0 top-10 z-50 w-72 rounded-xl border border-border bg-white p-2 shadow-lg dark:bg-card">
                  <div className="grid grid-cols-2 gap-1">
                    {CATEGORIES.map((cat) => (
                      <Link
                        key={cat.slug}
                        href={`/search?category=${encodeURIComponent(cat.slug)}`}
                        onClick={() => setCategoriesOpen(false)}
                        className="rounded-lg px-2.5 py-2 transition-colors hover:bg-slate-50 dark:hover:bg-secondary"
                      >
                        <p className="text-sm font-medium text-foreground">
                          {cat.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {cat.subtitle}
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/deals"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/deals")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
              )}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>Deals</span>
            </Link>

            <Link
              href="/compare"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/compare")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
              )}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              <span>Compare</span>
              {mounted && compareItems.length > 0 && (
                <span className="ml-0.5 rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-semibold text-white">
                  {compareItems.length}
                </span>
              )}
            </Link>
          </nav>
        </div>

        {/* RIGHT: Alerts + Wishlist + Dashboard + User Profile/Avatar + Theme Toggle */}
        <div className="flex shrink-0 items-center gap-1">
          <div className="hidden items-center gap-0.5 md:flex">
            <Link
              href="/alerts"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/alerts")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
              )}
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Alerts</span>
            </Link>

            <Link
              href="/wishlist"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/wishlist")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
              )}
            >
              <Heart className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Wishlist</span>
            </Link>

            <Link
              href="/dashboard"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/dashboard")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-gray-600 hover:bg-slate-50 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
              )}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Dashboard</span>
            </Link>
          </div>

          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle theme"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="Switch Light / Dark theme"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-500" />
            ) : (
              <Moon className="h-4 w-4 text-slate-600" />
            )}
          </Button>

          {/* User Profile / Avatar Menu */}
          {userEmail ? (
            <div ref={profileRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                aria-label="User profile menu"
                className="flex items-center gap-1.5 rounded-full border border-border bg-slate-50 py-1 pl-1 pr-2 text-xs font-medium text-foreground hover:bg-slate-100 dark:bg-secondary dark:hover:bg-secondary/80 cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-semibold text-white">
                  {userInitial}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-border bg-white p-1.5 shadow-lg dark:bg-card">
                  <div className="border-b border-border px-2.5 py-2">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Signed in as
                    </p>
                    <p className="truncate text-xs font-medium text-foreground">
                      {userEmail}
                    </p>
                  </div>
                  <Link
                    href="/dashboard"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground hover:bg-slate-50 dark:hover:bg-secondary"
                  >
                    <LayoutDashboard className="h-4 w-4 text-emerald-600" />
                    <span>Dashboard</span>
                  </Link>
                  <Link
                    href="/admin"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground hover:bg-slate-50 dark:hover:bg-secondary"
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span>API & Admin Console</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-border px-2.5 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/admin" title="API Integrations Console">
                  <ShieldCheck className="h-4 w-4 text-slate-600" />
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/login">Log in</Link>
              </Button>
              <Button variant="emerald" size="sm" asChild>
                <Link href="/signup">Sign up</Link>
              </Button>
            </div>
          )}

          {/* Mobile Hamburger */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-border bg-white p-4 shadow-lg dark:bg-card lg:hidden">
          <div className="mb-3">
            <DataSourceIndicator
              mode={activeProviders.length > 0 ? "live" : "unconfigured"}
              providers={activeProviders}
              compact
            />
          </div>

          <form onSubmit={handleSearchSubmit} className="mb-4 flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products across Indian stores..."
              className="h-9 flex-1 rounded-lg border border-border bg-slate-50 px-3 text-sm text-gray-900 dark:bg-background dark:text-foreground"
            />
            <Button type="submit" variant="emerald" size="sm">
              Go
            </Button>
          </form>

          <div className="mb-3">
            <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/search?category=${encodeURIComponent(cat.slug)}`}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full border border-border bg-slate-50 px-3 py-1 text-xs font-medium text-foreground hover:border-emerald-300 hover:bg-emerald-50 dark:bg-secondary"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-3">
            <Link
              href="/deals"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <Tag className="h-4 w-4 text-emerald-600" />
              <span>Deals</span>
            </Link>
            <Link
              href="/compare"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <GitCompareArrows className="h-4 w-4 text-emerald-600" />
              <span>
                Compare{mounted && compareItems.length > 0 ? ` (${compareItems.length})` : ""}
              </span>
            </Link>
            <Link
              href="/alerts"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <Bell className="h-4 w-4 text-emerald-600" />
              <span>Alerts</span>
            </Link>
            <Link
              href="/wishlist"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <Heart className="h-4 w-4 text-emerald-600" />
              <span>Wishlist</span>
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <LayoutDashboard className="h-4 w-4 text-emerald-600" />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-slate-50 dark:text-foreground dark:hover:bg-secondary"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Admin API</span>
            </Link>
          </div>

          <div className="mt-3 flex gap-2 border-t border-border pt-3">
            {userEmail ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={handleLogout}
              >
                <User className="h-4 w-4" />
                <span>Log out ({userEmail})</span>
              </Button>
            ) : (
              <>
                <Button variant="outline" size="sm" className="flex-1" asChild>
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Log in
                  </Link>
                </Button>
                <Button variant="emerald" size="sm" className="flex-1" asChild>
                  <Link href="/signup" onClick={() => setMobileOpen(false)}>
                    Sign up
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
