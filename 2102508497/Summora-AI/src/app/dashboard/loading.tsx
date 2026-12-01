export default function DashboardLoading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="h-44 rounded-3xl bg-muted/60" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="h-28 rounded-2xl bg-muted/50" />
        <div className="h-28 rounded-2xl bg-muted/50" />
        <div className="h-28 rounded-2xl bg-muted/50" />
      </div>
      <div className="h-80 rounded-3xl bg-muted/40" />
    </div>
  );
}
