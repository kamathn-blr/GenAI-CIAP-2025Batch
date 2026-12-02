import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-neutral-100 py-6 print:hidden">
      <div className="mx-auto max-w-2xl px-5 text-center">
        <Link
          href="/docs"
          className="text-xs text-neutral-300 transition-colors hover:text-neutral-500"
        >
          Developers
        </Link>
      </div>
    </footer>
  );
}
