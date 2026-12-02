"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PriceHistoryPoint, PriceHistoryStats } from "@/lib/types/product";
import { formatPrice } from "@/lib/utils";

export function PriceHistoryChart({
  points,
  stats,
  currency = "INR",
}: {
  points: PriceHistoryPoint[];
  stats: PriceHistoryStats;
  currency?: string;
}) {
  const chartData = points.map((pt) => ({
    date: new Date(pt.recordedAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    }),
    fullDate: new Date(pt.recordedAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    price: pt.price,
    retailer: pt.retailerName,
  }));

  const TrendIcon =
    stats.trend === "falling"
      ? ArrowDownRight
      : stats.trend === "rising"
        ? ArrowUpRight
        : Minus;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Price History & Analytics</CardTitle>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Info className="h-3.5 w-3.5" />
            Source: {stats.sourceLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stats.isDemo && <Badge variant="warning">Demo Sample Data</Badge>}
          <Badge
            variant={
              stats.trend === "falling"
                ? "success"
                : stats.trend === "rising"
                  ? "destructive"
                  : "secondary"
            }
          >
            <TrendIcon className="h-3.5 w-3.5" />
            {stats.trend === "falling"
              ? "Falling Trend"
              : stats.trend === "rising"
                ? "Rising Trend"
                : stats.trend === "stable"
                  ? "Stable Price"
                  : "Insufficient History"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Current Best</p>
            <p className="mt-1 text-lg font-bold">
              {formatPrice(stats.currentPrice, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Lowest Recorded</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {formatPrice(stats.lowestPrice, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Highest Recorded</p>
            <p className="mt-1 text-lg font-bold">
              {formatPrice(stats.highestPrice, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Average Price</p>
            <p className="mt-1 text-lg font-bold">
              {formatPrice(stats.averagePrice, currency)}
            </p>
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  width={72}
                  tickFormatter={(v) =>
                    `₹${Number(v).toLocaleString("en-IN")}`
                  }
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  formatter={(value) => [
                    formatPrice(Number(value), currency),
                    "Price",
                  ]}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullDate || ""
                  }
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--foreground)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  fill="url(#priceGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-medium">No verified historical snapshots yet</p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              PriceWise never invents historical charts. Connect Keepa API
              (KEEPA_API_KEY) for Amazon.in history or trigger price refreshes
              over time to build verified snapshots.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
