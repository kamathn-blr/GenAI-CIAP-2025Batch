"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  FullProviderIntegrationStatus,
  ServiceIntegrationStatus,
} from "@/lib/providers/provider-config-store";
import { formatRelativeTime } from "@/lib/utils";

function connectionBadgeVariant(
  status: FullProviderIntegrationStatus["connectionStatus"]
) {
  switch (status) {
    case "CONNECTED":
      return "success";
    case "DISABLED":
      return "secondary";
    case "ERROR":
    case "INVALID RESPONSE":
      return "destructive";
    case "RATE LIMITED":
    case "TEMPORARILY UNAVAILABLE":
    case "AUTHORIZATION REQUIRED":
    case "MISSING CREDENTIALS":
      return "warning";
    default:
      return "warning";
  }
}

function authBadgeVariant(status: FullProviderIntegrationStatus["authStatus"]) {
  switch (status) {
    case "Authenticated":
      return "success";
    case "Configured (Unverified)":
      return "info";
    case "Disabled":
      return "secondary";
    case "Auth Error":
      return "destructive";
    default:
      return "warning";
  }
}

export function ApiIntegrationsPanel({
  initialProviders,
  initialServices,
}: {
  initialProviders: FullProviderIntegrationStatus[];
  initialServices: ServiceIntegrationStatus[];
}) {
  const [providers, setProviders] = React.useState(initialProviders);
  const [services, setServices] = React.useState(initialServices);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = React.useState(false);

  const handleToggle = async (
    providerId: FullProviderIntegrationStatus["id"],
    nextEnabled: boolean
  ) => {
    setBusyId(providerId);
    try {
      const res = await fetch("/api/admin/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId, enabled: nextEnabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update provider state");
        return;
      }
      setProviders(data.providers);
      setServices(data.services);
      toast.success(
        `${providerId} ${nextEnabled ? "enabled" : "disabled"} successfully`
      );
    } catch {
      toast.error("Network error updating provider state");
    } finally {
      setBusyId(null);
    }
  };

  const handleTest = async (providerId: FullProviderIntegrationStatus["id"]) => {
    setBusyId(`test-${providerId}`);
    try {
      const res = await fetch("/api/admin/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", providerId }),
      });
      const data = await res.json();
      if (data.providers) setProviders(data.providers);
      if (data.services) setServices(data.services);
      if (res.ok && data.ok) {
        toast.success(data.message);
      } else {
        toast.error(data.message || data.error || "Provider check failed");
      }
    } catch {
      toast.error("Network error testing provider");
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      const res = await fetch("/api/admin/providers?refresh=true");
      const data = await res.json();
      if (res.ok) {
        setProviders(data.providers);
        setServices(data.services);
        toast.success("Refreshed live quota & authentication telemetry");
      }
    } finally {
      setRefreshingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Core Infrastructure Services */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4 text-emerald-600" />
            Core Backend & AI Integrations
          </CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefreshAll}
            disabled={refreshingAll}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshingAll ? "animate-spin" : ""}`}
            />
            Verify Live Status
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-background p-4 text-sm"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{svc.name}</p>
                    <p className="text-xs text-muted-foreground">{svc.category}</p>
                  </div>
                  <Badge variant={connectionBadgeVariant(svc.connectionStatus)}>
                    {svc.connectionStatus}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge variant={authBadgeVariant(svc.authStatus)}>
                    {svc.authStatus}
                  </Badge>
                  <Badge variant="outline">{svc.pricingLabel}</Badge>
                </div>
              </div>

              <div className="mt-4 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
                <p>
                  <strong className="text-foreground">Quota:</strong>{" "}
                  {svc.remainingQuota || "—"}
                </p>
                <p>
                  <strong className="text-foreground">Last Success:</strong>{" "}
                  {svc.lastSuccessAt
                    ? formatRelativeTime(svc.lastSuccessAt)
                    : "Not yet checked"}
                </p>
                <p>
                  <strong className="text-foreground">Missing Creds:</strong>{" "}
                  {svc.missingEnvVars.length > 0
                    ? svc.missingEnvVars.join(", ")
                    : "None"}
                </p>
                {svc.lastError && (
                  <p className="text-red-600 dark:text-red-400">
                    <strong>Last Error:</strong> {svc.lastError}
                  </p>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Centralized Product Provider API Integration Table */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-emerald-600" />
              Marketplace Product-Data API Integrations
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              SerpApi Google Shopping is prioritized as the primary free-tier Indian
              marketplace aggregator. Optional providers activate automatically when
              valid credentials are added and enabled.
            </p>
          </div>
          <Badge variant="info" className="w-fit">
            <ShieldCheck className="h-3.5 w-3.5" />
            Extensible Adapter Registry
          </Badge>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Connection</TableHead>
                <TableHead>Auth Status</TableHead>
                <TableHead>Free / Paid</TableHead>
                <TableHead>API Usage</TableHead>
                <TableHead>Remaining Quota</TableHead>
                <TableHead>Latency</TableHead>
                <TableHead>Last Success</TableHead>
                <TableHead>Last Failed</TableHead>
                <TableHead>Last Error</TableHead>
                <TableHead>Missing Credentials</TableHead>
                <TableHead className="text-right">Enabled & Test</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{p.name}</span>
                        {p.isPrimary && (
                          <Badge variant="success">Primary</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {p.marketplace}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant={connectionBadgeVariant(p.connectionStatus)}>
                      {p.connectionStatus === "CONNECTED" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : p.connectionStatus === "ERROR" ? (
                        <XCircle className="h-3 w-3" />
                      ) : null}
                      {p.connectionStatus}
                    </Badge>
                  </TableCell>

                  <TableCell>
                    <Badge variant={authBadgeVariant(p.authStatus)}>
                      {p.authStatus}
                    </Badge>
                  </TableCell>

                  <TableCell className="text-xs">
                    <Badge
                      variant={p.pricingTier === "paid" ? "warning" : "outline"}
                    >
                      {p.pricingLabel}
                    </Badge>
                  </TableCell>

                  <TableCell className="font-mono text-xs">
                    {p.apiUsage} req
                    {p.failedRequests > 0 && (
                      <span className="ml-1 text-red-500">
                        ({p.failedRequests} err)
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-xs">
                    {p.quotaLabel}
                  </TableCell>

                  <TableCell className="font-mono text-xs text-slate-600">
                    {p.lastDurationMs !== null ? `${p.lastDurationMs}ms` : "—"}
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    {p.lastSuccessAt
                      ? formatRelativeTime(p.lastSuccessAt)
                      : "None yet"}
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    {p.lastFailedAt
                      ? formatRelativeTime(p.lastFailedAt)
                      : "None"}
                  </TableCell>

                  <TableCell className="max-w-[180px] text-xs">
                    {p.lastError ? (
                      <span
                        className="line-clamp-2 text-red-600 dark:text-red-400"
                        title={p.lastError}
                      >
                        {p.lastError}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </TableCell>

                  <TableCell className="max-w-[180px] font-mono text-[11px] text-muted-foreground">
                    {p.missingEnvVars.length > 0
                      ? p.missingEnvVars.join(", ")
                      : "All configured"}
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Switch
                        checked={p.enabled}
                        disabled={busyId === p.id}
                        onCheckedChange={(checked) => handleToggle(p.id, checked)}
                        aria-label={`Toggle ${p.name}`}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!p.configured || busyId === `test-${p.id}`}
                        onClick={() => handleTest(p.id)}
                      >
                        {busyId === `test-${p.id}` ? "Testing..." : "Test"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
