export default function SummarizerLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-10 w-64 rounded-xl bg-muted/60" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 h-[500px] rounded-3xl bg-muted/50" />
        <div className="lg:col-span-7 h-[500px] rounded-3xl bg-muted/40" />
      </div>
    </div>
  );
}
