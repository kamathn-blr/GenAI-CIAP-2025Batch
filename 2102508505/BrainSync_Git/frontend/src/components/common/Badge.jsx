export function Badge({ children, variant = 'lime', size = 'sm' }) {
  const variants = {
    lime: 'bg-lime-400/10 text-lime-400 border border-lime-400/30',
    zinc: 'bg-zinc-800 text-zinc-300 border border-zinc-700/60',
    emerald: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30',
    amber: 'bg-amber-500/10 text-amber-400 border border-amber-500/30',
    rose: 'bg-rose-500/10 text-rose-400 border border-rose-500/30',
  };

  const sizes = {
    xs: 'text-[10px] px-2 py-0.5',
    sm: 'text-xs px-2.5 py-1',
    md: 'text-sm px-3 py-1.5',
  };

  return (
    <span className={`inline-flex items-center font-bold rounded-full ${variants[variant] || variants.lime} ${sizes[size]}`}>
      {children}
    </span>
  );
}
