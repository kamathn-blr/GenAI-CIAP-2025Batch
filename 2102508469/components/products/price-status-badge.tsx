import { Badge } from "@/components/ui/badge";
import type { PriceStatus } from "@/lib/types/product";

export function PriceStatusBadge({
  status,
  freshnessLabel,
}: {
  status: PriceStatus;
  isDemo?: boolean;
  freshnessLabel?: string;
}) {
  switch (status) {
    case "verified_live":
      return (
        <Badge variant="success">{freshnessLabel || "Live"}</Badge>
      );
    case "cached":
      return (
        <Badge variant="info">{freshnessLabel || "Cached"}</Badge>
      );
    case "stale":
      return <Badge variant="warning">{freshnessLabel || "Stale"}</Badge>;
    default:
      return (
        <Badge variant="secondary">{freshnessLabel || "Unavailable"}</Badge>
      );
  }
}
