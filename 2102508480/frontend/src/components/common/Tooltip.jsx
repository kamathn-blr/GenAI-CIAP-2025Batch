export default function Tooltip({ label, children }) {
  return (
    <div className="relative group inline-flex">
      {children}
      <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#15162B] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 z-40">
        {label}
      </span>
    </div>
  );
}
