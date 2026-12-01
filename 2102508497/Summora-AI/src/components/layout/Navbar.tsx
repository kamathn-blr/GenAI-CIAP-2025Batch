'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  Sparkles,
  Home,
  LayoutDashboard,
  FileText,
  LogIn,
  UserPlus,
  LogOut,
  ListTodo,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { useUser } from '@/lib/useUser';
import { supabase } from '@/lib/supabase/client';

interface NavLink {
  label: string;
  href: string;
  icon: React.ElementType;
}

const navLinks: NavLink[] = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'AI Summarizer', href: '/dashboard/summarizer', icon: FileText },
];

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser();

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const profileMenuRef = React.useRef<HTMLDivElement>(null);

  const fullName =
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    (user?.user_metadata?.name as string | undefined)?.trim() ||
    '';
  const displayName = fullName || user?.email || 'Account';
  const initials = getInitials(fullName, user?.email);

  // Close menus on route change
  React.useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  // Close profile dropdown on outside click or Escape key
  React.useEffect(() => {
    if (!profileMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Sign out error:', error.message);
      }
      setProfileMenuOpen(false);
      setMobileMenuOpen(false);
      if (pathname?.startsWith('/dashboard')) {
        router.push('/login');
      }
    } finally {
      setSigningOut(false);
    }
  };

  const isLinkActive = (href: string) => {
    if (href === '/') {
      return pathname === '/';
    }
    if (href === '/dashboard') {
      return pathname === '/dashboard';
    }
    return pathname?.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/80 bg-background/85 backdrop-blur-md transition-colors select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* LEFT: Logo & Brand Name with Subtitle */}
        <div className="flex items-center shrink-0">
          <Logo href="/" size="sm" />
        </div>

        {/* CENTER: Navigation Links (Desktop) */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-1.5 bg-muted/40 p-1.5 rounded-2xl border border-border/60">
          {navLinks.map((link) => {
            const active = isLinkActive(link.href);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={true}
                className={`relative flex items-center space-x-1.5 lg:space-x-2 px-2.5 lg:px-4 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                  active
                    ? 'bg-purple-600/10 text-purple-700 dark:text-purple-300 font-bold border border-purple-500/30 shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-purple-600 dark:text-purple-400' : 'text-muted-foreground'
                  }`}
                />
                <span>{link.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-purple-600 dark:bg-purple-400 rounded-full" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* RIGHT: Theme Toggle, New Summary & Auth Controls */}
        <div className="flex items-center space-x-2">
          <ThemeToggle />

          <Link href="/dashboard/summarizer" prefetch={true} className="hidden sm:inline-flex">
            <Button
              size="sm"
              className="space-x-1.5 text-xs font-bold shadow-md shadow-purple-500/20 bg-gradient-to-r from-purple-600 via-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl px-3 lg:px-3.5 h-9 active:scale-[0.98] transition-transform whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>New Summary</span>
            </Button>
          </Link>

          {/* Desktop Auth Section */}
          {user ? (
            <div ref={profileMenuRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="flex items-center space-x-2 h-9 pl-1.5 pr-2.5 rounded-xl border border-border/80 bg-card/80 hover:bg-muted/80 hover:border-purple-500/40 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
              >
                <span className="h-6 w-6 rounded-lg bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-xs">
                  {initials}
                </span>
                <span className="max-w-[120px] lg:max-w-[150px] truncate text-xs font-semibold text-foreground">
                  {displayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
                    profileMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="User menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-xl shadow-xl shadow-purple-500/10 p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <div className="px-3 py-2 border-b border-border/60 mb-1">
                    {fullName && (
                      <p className="text-xs font-bold text-foreground truncate">
                        {fullName}
                      </p>
                    )}
                    {user.email && (
                      <p className="text-[11px] text-muted-foreground truncate">
                        {user.email}
                      </p>
                    )}
                  </div>

                  <Link
                    href="/dashboard"
                    role="menuitem"
                    prefetch={true}
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-purple-500/10 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                  >
                    <ListTodo className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                    <span>My Tasks</span>
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleLogout}
                    className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-60"
                  >
                    {signingOut ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                    <span>{signingOut ? 'Logging out...' : 'Logout'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center space-x-2">
              <Link href="/login" prefetch={true}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 lg:px-3.5 rounded-xl text-xs font-semibold border border-border/80 bg-card/70 hover:bg-purple-500/10 hover:border-purple-500/40 hover:text-purple-700 dark:hover:text-purple-300 text-foreground transition-all space-x-1.5 whitespace-nowrap"
                >
                  <LogIn className="hidden lg:inline h-3.5 w-3.5 shrink-0" />
                  <span>Login</span>
                </Button>
              </Link>

              <Link href="/signup" prefetch={true}>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-9 px-3 lg:px-3.5 rounded-xl text-xs font-bold border border-purple-500/35 bg-purple-600/10 hover:bg-purple-600/20 text-purple-700 dark:text-purple-300 transition-all space-x-1.5 whitespace-nowrap shadow-none"
                >
                  <UserPlus className="hidden lg:inline h-3.5 w-3.5 shrink-0" />
                  <span>Get Started</span>
                </Button>
              </Link>
            </div>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 transition-colors"
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* MOBILE COLLAPSIBLE MENU */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-border/80 bg-background/95 backdrop-blur-xl px-4 pt-3 pb-5 space-y-3 shadow-xl transition-all animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="space-y-1">
            {navLinks.map((link) => {
              const active = isLinkActive(link.href);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={true}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    active
                      ? 'bg-purple-600/10 text-purple-700 dark:text-purple-300 font-bold border border-purple-500/20'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      active ? 'text-purple-600 dark:text-purple-400' : 'text-muted-foreground'
                    }`}
                  />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2.5">
            <Link
              href="/dashboard/summarizer"
              prefetch={true}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full"
            >
              <Button
                size="sm"
                className="w-full space-x-2 text-xs font-bold shadow-md shadow-purple-500/20 bg-gradient-to-r from-purple-600 via-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl h-10"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>New Summary</span>
              </Button>
            </Link>

            {user ? (
              <div className="rounded-2xl border border-border/80 bg-card/70 p-3 space-y-2">
                <div className="flex items-center space-x-2.5 pb-2 border-b border-border/60">
                  <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-foreground truncate">
                      {displayName}
                    </p>
                    {user.email && fullName && (
                      <p className="text-[11px] text-muted-foreground truncate">
                        {user.email}
                      </p>
                    )}
                  </div>
                </div>

                <Link
                  href="/dashboard"
                  prefetch={true}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-purple-500/10 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                >
                  <ListTodo className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  <span>My Tasks</span>
                </Link>

                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleLogout}
                  className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-60"
                >
                  {signingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  <span>{signingOut ? 'Logging out...' : 'Logout'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  prefetch={true}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-10 rounded-xl text-xs font-semibold border border-border/80 bg-card/70 hover:bg-purple-500/10 hover:border-purple-500/40 hover:text-purple-700 dark:hover:text-purple-300 space-x-1.5"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Login</span>
                  </Button>
                </Link>

                <Link
                  href="/signup"
                  prefetch={true}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full"
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full h-10 rounded-xl text-xs font-bold border border-purple-500/35 bg-purple-600/10 hover:bg-purple-600/20 text-purple-700 dark:text-purple-300 space-x-1.5 shadow-none"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Get Started</span>
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
