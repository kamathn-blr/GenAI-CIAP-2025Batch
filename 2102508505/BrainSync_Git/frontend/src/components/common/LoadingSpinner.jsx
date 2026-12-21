export function LoadingSpinner({ text = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center p-12 gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-lime-400 border-t-transparent animate-spin" />
      {text && <p className="text-xs font-semibold text-zinc-400 animate-pulse">{text}</p>}
    </div>
  );
}
