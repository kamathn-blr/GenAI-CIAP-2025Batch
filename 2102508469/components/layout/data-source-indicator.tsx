import { AlertCircle, Clock, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function DataSourceIndicator({
  mode,
  providers = [],
  compact = false,
}: {
  mode: "live" | "mixed" | "demo" | "unconfigured";
  providers?: string[];
  compact?: boolean;
}) {
  const isLive = mode === "live";
  const isCached = mode === "mixed";

  if (compact) {
    if (isLive) {
      return (
        <Badge variant="success" className="gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Live
          {providers.length > 0 ? ` · ${providers.join(", ")}` : ""}
        </Badge>
      );
    }
    if (isCached) {
      return (
        <Badge variant="info" className="gap-1.5">
          <Clock className="h-3 w-3" />
          Cached
          {providers.length > 0 ? ` · ${providers.join(", ")}` : ""}
        </Badge>
      );
    }
    return (
      <Badge variant="warning" className="gap-1.5">
        <AlertCircle className="h-3 w-3" />
        Provider Required
      </Badge>
    );
  }

  if (isLive) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
        <Radio className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>
          <strong>Live Data:</strong> Freshly fetched marketplace listings from{" "}
          <span className="font-mono">
            {providers.length > 0 ? providers.join(", ") : "authorized providers"}
          </span>
          .
        </span>
      </div>
    );
  }

  if (isCached) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
        <Clock className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <span>
          <strong>Cached Provider Data:</strong> Previously retrieved authentic
          marketplace listings shown with original fetch timestamps.
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <span>
        <strong>Live Provider Required:</strong> Configure a live marketplace API
        key (e.g. <code>SERPAPI_API_KEY</code>) in <code>.env.local</code> to
        retrieve real product listings.
      </span>
    </div>
  );
}
