"use client";

import * as React from "react";
import { BellPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { NormalizedProduct } from "@/lib/types/product";
import { formatPrice } from "@/lib/utils";

export function PriceAlertDialog({
  product,
  triggerLabel = "Set Price Alert",
}: {
  product: NormalizedProduct;
  triggerLabel?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const defaultTarget = product.bestPrice
    ? Math.max(1, Math.round(product.bestPrice * 0.9))
    : 10000;
  const [targetPrice, setTargetPrice] = React.useState<string>(
    String(defaultTarget)
  );
  const [retailerFilter, setRetailerFilter] = React.useState<string>("any");
  const [notifyInApp, setNotifyInApp] = React.useState(true);
  const [notifyEmail, setNotifyEmail] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const retailers = Array.from(
    new Map(
      product.offers.map((o) => [o.retailerSlug, o.retailerName])
    ).entries()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericTarget = Number.parseFloat(targetPrice);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      toast.error("Please enter a valid target price.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          targetPrice: numericTarget,
          retailerFilter,
          notifyInApp,
          notifyEmail,
        }),
      });

      const data = await res.json();
      if (res.status === 401) {
        toast.error("Please sign in to create price alerts.");
        return;
      }
      if (!res.ok) {
        toast.error(data.error || "Could not create alert.");
        return;
      }

      toast.success(
        `Price alert created! We'll alert you at ${formatPrice(
          numericTarget,
          product.currency
        )}.`
      );
      setOpen(false);
    } catch {
      toast.error("Network error creating price alert.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <BellPlus className="h-4 w-4" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Price Drop Alert</DialogTitle>
          <DialogDescription>
            Current best price:{" "}
            <strong>{formatPrice(product.bestPrice, product.currency)}</strong>.
            You will be notified when a verified offer hits your target.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="targetPrice">Target Price ({product.currency})</Label>
            <Input
              id="targetPrice"
              type="number"
              min="1"
              step="1"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="retailerFilter">Retailer</Label>
            <NativeSelect
              id="retailerFilter"
              value={retailerFilter}
              onChange={(e) => setRetailerFilter(e.target.value)}
            >
              <option value="any">Any Verified Retailer</option>
              {retailers.map(([slug, name]) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">In-App Notification</p>
              <p className="text-xs text-muted-foreground">
                Appears in your Alerts & Dashboard feed
              </p>
            </div>
            <Switch checked={notifyInApp} onCheckedChange={setNotifyInApp} />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Email Notification (Resend)</p>
              <p className="text-xs text-muted-foreground">
                Sends email when scheduled refresh triggers
              </p>
            </div>
            <Switch checked={notifyEmail} onCheckedChange={setNotifyEmail} />
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Creating Alert..." : "Activate Price Alert"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
