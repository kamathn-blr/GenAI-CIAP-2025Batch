import Link from "next/link";
import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { ApiIntegrationsPanel } from "@/components/admin/api-integrations-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAdminOverviewServer } from "@/lib/services/admin-service";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const overview = await getAdminOverviewServer();

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            {overview.authorized ? (
              <ShieldCheck className="h-6 w-6 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-6 w-6 text-amber-500" />
            )}
            Admin & API Integration Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Centralized marketplace API health, free/paid tier quota monitoring,
            enable/disable controls, and provider sync telemetry.
          </p>
        </div>
        <Badge variant={overview.authorized ? "success" : "destructive"}>
          {overview.authorized ? "Admin Authorized" : "Restricted Access"}
        </Badge>
      </div>

      {!overview.authorized ? (
        <Card className="border-amber-200 dark:border-amber-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Server-Side Administrator Authorization Required
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">{overview.reason}</p>
            {overview.needsGrantsSql && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                Run <code>supabase/migrations/0003_grants_and_provider_config.sql</code>{" "}
                in your Supabase SQL Editor to grant role privileges to{" "}
                <code>anon</code>, <code>authenticated</code>, and{" "}
                <code>service_role</code>.
              </div>
            )}
            <div className="rounded-lg border border-border bg-background p-4 font-mono text-xs">
              UPDATE public.profiles SET role = &apos;admin&apos; WHERE email = &apos;your-email@example.com&apos;;
            </div>
            <div className="flex gap-2">
              <Button asChild>
                <Link href="/login">Log in</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/">Return Home</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Application Statistics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Users", overview.stats.usersCount],
              ["Indexed Products", overview.stats.productsCount],
              ["Retailer Offers", overview.stats.offersCount],
              ["Active Alerts", overview.stats.activeAlertsCount],
              ["Categories", overview.stats.categoriesCount],
            ].map(([label, val]) => (
              <Card key={String(label)} className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold">{val}</p>
              </Card>
            ))}
          </div>

          {/* Centralized API Integration Control Center */}
          <ApiIntegrationsPanel
            initialProviders={overview.providers}
            initialServices={overview.services}
          />

          {/* Provider Sync Logs & Users */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Provider Sync Logs</CardTitle>
              </CardHeader>
              <CardContent>
                {overview.recentSyncLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No provider sync logs recorded yet.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Provider</TableHead>
                        <TableHead>Operation</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead>Time</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overview.recentSyncLogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="font-medium">{log.provider_id}</TableCell>
                          <TableCell className="text-xs">{log.operation}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                log.status === "success" ? "success" : "destructive"
                              }
                            >
                              {log.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.duration_ms ? `${log.duration_ms}ms` : "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatRelativeTime(log.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Registered Users</CardTitle>
              </CardHeader>
              <CardContent>
                {overview.recentUsers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No users found.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Joined</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overview.recentUsers.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="text-sm">{u.email || u.id}</TableCell>
                          <TableCell>
                            <Badge variant={u.role === "admin" ? "info" : "secondary"}>
                              {u.role}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatRelativeTime(u.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
