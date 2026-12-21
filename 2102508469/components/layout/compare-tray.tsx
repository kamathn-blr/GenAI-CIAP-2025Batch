"use client";

import Link from "next/link";
import { ArrowRight, GitCompareArrows, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCompare } from "@/components/providers/compare-context";
import { formatPrice } from "@/lib/utils";

export function CompareTray() {
  const { items, removeFromCompare, clearCompare } = useCompare();

  if (items.length === 0) return null;

  const idsParam = items.map((i) => encodeURIComponent(i.id)).join(",");

  return (
    <div className="fixed bottom-6 left-4 right-24 z-40 max-w-2xl rounded-2xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur-md sm:left-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-600 dark:text-emerald-400">
            <GitCompareArrows className="h-4 w-4" />
          </div>
          {items.map((item) => (
            <div
              key={item.id}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
            >
              <span className="max-w-[130px] truncate font-medium">
                {item.name}
              </span>
              <span className="text-muted-foreground">
                {formatPrice(item.bestPrice, item.currency)}
              </span>
              <button
                type="button"
                onClick={() => removeFromCompare(item.id)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label={`Remove ${item.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" onClick={clearCompare}>
            Clear
          </Button>
          <Button variant="emerald" size="sm" asChild>
            <Link href={`/compare?ids=${idsParam}`}>
              Compare ({items.length}/4)
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
