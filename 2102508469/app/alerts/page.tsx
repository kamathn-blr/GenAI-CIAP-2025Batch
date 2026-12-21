"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatPrice, formatRelativeTime } from "@/lib/utils";

interface PriceAlertRow {
  id: string;
  external_product_key: string;
  product_name: string;
  retailer_filter: string | null;
  target_price: number;
  current_price: number | null;
  currency: string;
  notify_in_app: boolean;
  notify_email: boolean;
  is_active: boolean;
  last_checked_at: string | null;
  last_triggered_at: string | null;
  triggered_price: number | null;
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

export default function AlertsPage() {
  const [alerts, setAlerts] = React.useState<PriceAlertRow[]>([]);
  const [notifications, setNotifications] = React.useState<NotificationRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [configured, setConfigured] = React.useState(true);
  const [unauthenticated, setUnauthenticated] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editPrice, setEditPrice] = React.useState("");

  React.useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/alerts"), fetch("/api/notifications")])
      .then(async ([alertsRes, notifRes]) => {
        if (!active) return;
        if (alertsRes.status === 401) {
          setUnauthenticated(true);
          return;
        }
        const aData = await alertsRes.json();
        const nData = await notifRes.json();
        if (!active) return;
        setConfigured(Boolean(aData.configured));
        setAlerts(aData.alerts ?? []);
        setNotifications(nData.notifications ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleActive = async (alert: PriceAlertRow) => {
    const res = await fetch(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !alert.is_active }),
    });
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alert.id ? { ...a, is_active: !a.is_active } : a
        )
      );
      toast.success(
        !alert.is_active ? "Price alert enabled" : "Price alert paused"
      );
    }
  };

  const saveEdit = async (alert: PriceAlertRow) => {
    const parsed = Number.parseFloat(editPrice);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Enter a valid target price");
      return;
    }
    const res = await fetch(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetPrice: parsed }),
    });
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alert.id ? { ...a, target_price: parsed } : a
        )
      );
      setEditingId(null);
      toast.success("Target price updated");
    }
  };

  const deleteAlert = async (id: string) => {
    const res = await fetch(`/api/alerts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      toast.info("Alert deleted");
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Bell className="h-6 w-6 text-emerald-600" />
          Price Alerts & Notifications
        </h1>
        <p className="text-sm text-muted-foreground">
          Set target prices on any product. Scheduled checks trigger in-app alerts
          and Resend email notifications when verified offers meet your threshold.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : unauthenticated ? (
        <Card className="p-8 text-center">
          <p className="font-semibold">Sign in to manage price alerts</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Price alerts are linked to your account for scheduled refresh notifications.
          </p>
          <Button className="mt-4" asChild>
            <Link href="/login">Log in</Link>
          </Button>
        </Card>
      ) : !configured ? (
        <Card className="p-8">
          <Badge variant="warning" className="mb-3">
            Supabase Required
          </Badge>
          <p className="font-semibold">Configure Supabase to persist price alerts</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>, and optionally{" "}
            <code>RESEND_API_KEY</code> in <code>.env.local</code>, then run the
            migrations in <code>supabase/migrations/</code>.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="text-lg font-semibold">Configured Alerts ({alerts.length})</h2>
            {alerts.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-sm text-muted-foreground">
                  No price alerts created yet. Open any product page and click
                  &ldquo;Set Price Alert&rdquo;.
                </p>
                <Button className="mt-4" variant="outline" asChild>
                  <Link href="/search">Find Products</Link>
                </Button>
              </Card>
            ) : (
              alerts.map((alert) => (
                <Card key={alert.id}>
                  <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/products/${encodeURIComponent(alert.external_product_key)}`}
                          className="font-semibold hover:underline"
                        >
                          {alert.product_name}
                        </Link>
                        <Badge variant={alert.is_active ? "success" : "secondary"}>
                          {alert.is_active ? "Active" : "Paused / Triggered"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Target:{" "}
                          <strong className="text-foreground">
                            {formatPrice(Number(alert.target_price), alert.currency)}
                          </strong>
                        </span>
                        <span>
                          Current:{" "}
                          {formatPrice(
                            alert.current_price !== null
                              ? Number(alert.current_price)
                              : null,
                            alert.currency
                          )}
                        </span>
                        <span>
                          Retailer: {alert.retailer_filter || "Any"}
                        </span>
                        <span>
                          Last checked:{" "}
                          {alert.last_checked_at
                            ? formatRelativeTime(alert.last_checked_at)
                            : "Pending cron"}
                        </span>
                      </div>

                      {editingId === alert.id && (
                        <div className="mt-2 flex items-center gap-2">
                          <Input
                            type="number"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            className="h-8 w-36"
                          />
                          <Button size="sm" onClick={() => saveEdit(alert)}>
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <Switch
                        checked={alert.is_active}
                        onCheckedChange={() => toggleActive(alert)}
                        aria-label="Toggle alert active state"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingId(alert.id);
                          setEditPrice(String(alert.target_price));
                        }}
                        aria-label="Edit target price"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteAlert(alert.id)}
                        aria-label="Delete alert"
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          <Card className="h-fit">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">In-App Notifications</CardTitle>
              {notifications.some((n) => !n.is_read) && (
                <Button variant="ghost" size="sm" onClick={markAllRead}>
                  <CheckCheck className="h-4 w-4" />
                  Mark read
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {notifications.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs ${
                      n.is_read
                        ? "border-border bg-background"
                        : "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-1 text-muted-foreground">{n.message}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{formatRelativeTime(n.created_at)}</span>
                      {n.action_url && (
                        <Link
                          href={n.action_url}
                          className="font-medium text-emerald-600 hover:underline"
                        >
                          View
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
