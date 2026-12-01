import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { logoutAction } from '@/app/auth/actions';
import { NavLinks, type NavItem } from '@/components/nav-links';
import { ThemeToggle } from '@/components/theme-toggle';
import { getSessionContext } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import './globals.css';

const themeInitScript =
  "try{var t=localStorage.getItem('curio-theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}";

export const metadata: Metadata = {
  title: 'Curio | A little space to learn',
  description: 'Explore a subject, try a lesson, and find your own learning rhythm.',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  let session: Awaited<ReturnType<typeof getSessionContext>> = {
    user: null,
    displayName: null,
    role: null,
    suspended: false,
  };

  if (isSupabaseConfigured()) {
    try {
      session = await getSessionContext();
    } catch {
      // Render public navigation if Supabase session lookup fails.
    }
  }

  const navItems: NavItem[] = [
    { href: '/', label: 'Explore' },
    { href: '/dashboard', label: 'Demo learning', matchPrefixes: ['/courses'] },
    ...(session.user
      ? [
          { href: '/classroom', label: 'Classroom' },
          { href: '/profile', label: 'Profile' },
          ...(session.role === 'instructor' || session.role === 'admin'
            ? [{ href: '/faculty', label: 'Faculty' }]
            : []),
          ...(session.role === 'admin' ? [{ href: '/admin', label: 'Admin' }] : []),
        ]
      : [
          { href: '/login', label: 'Sign in' },
          { href: '/signup', label: 'Sign up' },
        ]),
  ];

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="header">
          <Link className="brand" href="/" aria-label="Curio home">
            <span className="brand-mark" aria-hidden="true">
              c
            </span>
            Curio<span className="brand-period">.</span>
          </Link>
          <nav aria-label="Main navigation">
            <NavLinks items={navItems} />
            <ThemeToggle />
            {session.user ? (
              <form action={logoutAction}>
                <button type="submit" className="nav-button-link">
                  Sign out
                </button>
              </form>
            ) : null}
          </nav>
        </header>
        {!session.user ? (
          <div className="demo">
            Explore sample lessons freely, or sign in for persisted classroom progress.
          </div>
        ) : null}
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <div className="footer-brand">
              <Link className="footer-logo" href="/">
                <span className="brand-mark" aria-hidden="true">
                  c
                </span>
                <span>
                  Curio<span className="footer-dot">.</span>
                </span>
              </Link>
              <p className="footer-tagline">A little space for your curiosity.</p>
              <p className="footer-desc">
                Self-paced lessons across web foundations, databases, APIs, and web security.
              </p>
            </div>
            <div className="footer-columns">
              <div className="footer-col">
                <p className="footer-heading">Explore</p>
                <nav aria-label="Footer explore links">
                  <Link href="/">All courses</Link>
                  <Link href="/dashboard">Demo learning</Link>
                </nav>
              </div>
              <div className="footer-col">
                <p className="footer-heading">Account</p>
                <nav aria-label="Footer account links">
                  {session.user ? (
                    <>
                      <Link href="/classroom">Classroom</Link>
                      <Link href="/profile">Profile</Link>
                      {(session.role === 'instructor' || session.role === 'admin') && (
                        <Link href="/faculty">Faculty</Link>
                      )}
                      {session.role === 'admin' && <Link href="/admin">Admin</Link>}
                    </>
                  ) : (
                    <>
                      <Link href="/login">Sign in</Link>
                      <Link href="/signup">Create free account</Link>
                      <Link href="/forgot-password">Reset password</Link>
                    </>
                  )}
                </nav>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
