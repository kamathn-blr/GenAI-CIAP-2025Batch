import Link from "next/link";
import { TrendingDown } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border bg-slate-50 dark:bg-card">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="flex items-center gap-2 font-bold text-gray-900 dark:text-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <TrendingDown className="h-4 w-4" />
              </span>
              <span>PriceWise</span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
              Transparent Indian marketplace price comparison, exact variant matching,
              technical spec analysis, and grounded AI buying advice.
            </p>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-gray-900 dark:text-foreground">Discover</h4>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-muted-foreground">
              <li><Link href="/search" className="hover:text-emerald-700 dark:hover:text-foreground">Product Search</Link></li>
              <li><Link href="/deals" className="hover:text-emerald-700 dark:hover:text-foreground">Verified Deals</Link></li>
              <li><Link href="/compare" className="hover:text-emerald-700 dark:hover:text-foreground">Side-by-Side Compare</Link></li>
              <li><Link href="/assistant" className="hover:text-emerald-700 dark:hover:text-foreground">AI Buying Assistant</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-gray-900 dark:text-foreground">Account & Tracking</h4>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-muted-foreground">
              <li><Link href="/dashboard" className="hover:text-emerald-700 dark:hover:text-foreground">User Dashboard</Link></li>
              <li><Link href="/wishlist" className="hover:text-emerald-700 dark:hover:text-foreground">Wishlist</Link></li>
              <li><Link href="/alerts" className="hover:text-emerald-700 dark:hover:text-foreground">Price Alerts</Link></li>
              <li><Link href="/admin" className="hover:text-emerald-700 dark:hover:text-foreground">Admin & API Health</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-gray-900 dark:text-foreground">Price Accuracy Policy</h4>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-muted-foreground">
              PriceWise displays timestamped offers with freshness status and source
              retailer links. Checkout totals may vary based on delivery pin code,
              stock, bank discounts, or taxes at the retailer site.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} PriceWise. Built for transparent Indian e-commerce discovery.</p>
          <p>Prices shown in INR (₹) for Indian marketplaces unless specified.</p>
        </div>
      </div>
    </footer>
  );
}
