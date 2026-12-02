import Link from "next/link";

export function Header() {
  return (
    <header className="sticky top-0 z-10 w-full border-b border-neutral-100 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-5">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight text-neutral-900"
        >
          Paper<span className="text-indigo-600">Gen</span>
        </Link>
        <nav className="flex items-center gap-6">
          <Link
            href="/"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            New Paper
          </Link>
          <Link
            href="/history"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            History
          </Link>
        </nav>
      </div>
    </header>
  );
}
