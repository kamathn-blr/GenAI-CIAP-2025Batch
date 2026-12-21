'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export type NavItem = {
  href: string;
  label: string;
  matchPrefixes?: string[];
};

function isActivePath(pathname: string, item: NavItem): boolean {
  if (item.href === '/') return pathname === '/';
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  return Boolean(
    item.matchPrefixes?.some(
      prefix => pathname === prefix || pathname.startsWith(`${prefix}/`),
    ),
  );
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const activeIndex = items.findIndex(item => isActivePath(pathname, item));
  const itemsKey = items.map(item => `${item.href}:${item.label}`).join('|');

  const syncPill = useCallback(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const el = activeIndex >= 0 ? linkRefs.current[activeIndex] : null;
    if (!el) {
      pill.style.opacity = '0';
      return;
    }
    pill.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
    pill.style.width = `${el.offsetWidth}px`;
    pill.style.height = `${el.offsetHeight}px`;
    pill.style.opacity = '1';
  }, [activeIndex]);

  useLayoutEffect(() => {
    syncPill();
  }, [syncPill, itemsKey]);

  useEffect(() => {
    window.addEventListener('resize', syncPill);
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncPill())
        : null;
    if (observer && trackRef.current) {
      observer.observe(trackRef.current);
      const activeEl = activeIndex >= 0 ? linkRefs.current[activeIndex] : null;
      if (activeEl) observer.observe(activeEl);
    }
    void document.fonts?.ready.then(() => syncPill());
    return () => {
      window.removeEventListener('resize', syncPill);
      observer?.disconnect();
    };
  }, [syncPill, itemsKey, activeIndex]);

  return (
    <div ref={trackRef} className="nav-track">
      <span ref={pillRef} className="nav-pill" aria-hidden="true" />
      {items.map((item, idx) => {
        const active = idx === activeIndex;
        return (
          <Link
            key={item.href}
            ref={el => {
              linkRefs.current[idx] = el;
            }}
            href={item.href}
            className={`nav-link${active ? ' nav-link-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
