"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bell,
  Clock,
  GitCompareArrows,
  Heart,
  History,
  LayoutDashboard,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatPrice, formatRelativeTime } from "@/lib/utils";

interface DashboardPayload {
  configured: boolean;
  user?: { id: string; email?: string };
  profile?: {
    full_name: string | null;
    email: string | null;
    role: string;
    email_alerts_enabled: boolean;
  } | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  wishlist?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  alerts?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  comparisons?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  recentlyViewed?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  searchHistory?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  notifications?: any[];
}

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [unauthenticated, setUnauthenticated] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [emailAlerts, setEmailAlerts] = React.useState(true);
  const [savingProfile, setSavingProfile] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/dashboard")
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthenticated(true);
          return null;
        }
        return res.json();
      })
      .then((json: DashboardPayload | null) => {
        if (json) {
          setData(json);
          setFullName(json.profile?.full_name ?? "");
          setEmailAlerts(json.profile?.email_alerts_enabled ?? true);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          emailAlertsEnabled: emailAlerts,
        }),
      });
      if (res.ok) {
        toast.success("Profile updated");
      } else {
        toast.error("Failed to update profile");
      }
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <Card className="p-8">
          <LayoutDashboard className="mx-auto h-10 w-10 text-emerald-600" />
          <h1 className="mt-4 text-2xl font-bold">Sign in to Your Dashboard</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage your wishlist, saved comparisons, active price alerts, recently
            viewed products, search history, and notification preferences.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild>
              <Link href="/login">Log in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (data && !data.configured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <Card className="p-8">
          <Badge variant="warning" className="mb-3">
            Supabase Auth Not Configured
          </Badge>
          <h1 className="text-xl font-bold">User Dashboard Requires Supabase</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code>{" "}
            and apply the SQL migrations in <code>supabase/migrations/</code> to
            enable user accounts, cloud wishlists, saved comparisons, and price alerts.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">User Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as {data?.user?.email}
          </p>
        </div>
        {data?.profile?.role === "admin" && (
          <Button variant="outline" asChild>
            <Link href="/admin">Open Admin Console</Link>
          </Button>
        )}
      </div>

      {/* Overview Counters */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Saved Wishlist</span>
            <Heart className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold">{data?.wishlist?.length ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Price Alerts</span>
            <Bell className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{data?.alerts?.length ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Saved Comparisons</span>
            <GitCompareArrows className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{data?.comparisons?.length ?? 0}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Recently Viewed</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold">{data?.recentlyViewed?.length ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Profile Management */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4" />
              Profile & Alert Preferences
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Email Price Alerts</p>
                  <p className="text-xs text-muted-foreground">
                    Receive emails via Resend on drops
                  </p>
                </div>
                <Switch checked={emailAlerts} onCheckedChange={setEmailAlerts} />
              </div>
              <Button type="submit" className="w-full" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Saved Comparisons & Tracked Alerts */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Saved Comparisons</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/compare">New Comparison</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.comparisons ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No saved comparisons yet.
              </p>
            ) : (
              data!.comparisons!.map((c) => {
                const ids = (c.comparison_items ?? [])
                  .map((i: { external_product_key: string }) =>
                    encodeURIComponent(i.external_product_key)
                  )
                  .join(",");
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{c.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Saved {formatRelativeTime(c.created_at)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/compare?ids=${ids}`}>Open</Link>
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recently Viewed & Search History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4" />
              Recently Viewed Products
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data?.recentlyViewed ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Products you inspect will appear here.
              </p>
            ) : (
              data!.recentlyViewed!.map((rv) => (
                <Link
                  key={rv.id}
                  href={`/products/${encodeURIComponent(rv.external_product_key)}`}
                  className="flex items-center justify-between rounded-lg border border-border p-3 hover:bg-secondary/50"
                >
                  <span className="truncate text-sm font-medium">
                    {rv.product_snapshot?.name || rv.external_product_key}
                  </span>
                  <span className="text-sm font-semibold">
                    {formatPrice(rv.product_snapshot?.bestPrice)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4" />
              Recent Search History
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data?.searchHistory ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No recorded searches yet.
              </p>
            ) : (
              data!.searchHistory!.map((sh) => (
                <Link
                  key={sh.id}
                  href={`/search?q=${encodeURIComponent(sh.query)}`}
                  className="flex items-center justify-between rounded-lg border border-border p-3 hover:bg-secondary/50"
                >
                  <span className="text-sm font-medium">{sh.query}</span>
                  <span className="text-xs text-muted-foreground">
                    {sh.result_count} results · {formatRelativeTime(sh.searched_at)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
