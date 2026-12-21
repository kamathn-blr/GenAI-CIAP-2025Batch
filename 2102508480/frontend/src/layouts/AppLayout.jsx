import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../services/api';
import { cn, formatDateTime } from '../utils/format';
import Avatar from '../components/common/Avatar';
import Tooltip from '../components/common/Tooltip';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/projects', label: 'My Projects', icon: FolderKanban },
  { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/assistant', label: 'AI Assistant', icon: Sparkles, ai: true },
  { to: '/teams', label: 'Team Workspace', icon: Users },
  { to: '/chat', label: 'Team Chat & Calls', icon: MessageSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadNotifications = async () => {
    try {
      const [countRes, listRes] = await Promise.all([
        api.get('/notifications/unread-count'),
        api.get('/notifications?limit=6'),
      ]);
      setUnreadCount(countRes.data.unread_count || 0);
      setRecentNotifs(listRes.data || []);
    } catch {
      // ignore background poll errors
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [location.pathname]);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const handleMarkRead = async (notif) => {
    try {
      if (!notif.is_read) {
        await api.patch(`/notifications/${notif.id}/read`);
        loadNotifications();
      }
      if (notif.link) navigate(notif.link);
      setNotifOpen(false);
    } catch {
      // ignore
    }
  };

  const renderSidebarLinks = (isCollapsed = false) => (
    <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Primary Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                isActive
                  ? item.ai
                    ? 'ai-gradient text-white shadow-glow'
                    : 'bg-[#6257E8] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-[#15162B] dark:hover:text-white',
                isCollapsed && 'justify-center px-2'
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            {!isCollapsed && (
              <span className="flex-1 truncate flex items-center justify-between">
                <span>{item.label}</span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="ml-2 rounded-full bg-[#EF4444] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F7FC] dark:bg-[#15162B]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] transition-all duration-200 sticky top-0 h-screen shrink-0 z-30',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b border-[#E5E6F3] dark:border-[#2D3158]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ai-gradient text-white shadow-glow">
              <Sparkles className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <span className="font-display text-base font-extrabold tracking-tight text-[#15162B] dark:text-white">
                  TeamMate <span className="text-[#6257E8] dark:text-[#A78BFA]">AI</span>
                </span>
              </div>
            )}
          </div>
          <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-slate-700 dark:hover:text-white"
              aria-label="Toggle sidebar"
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </Tooltip>
        </div>

        {renderSidebarLinks(collapsed)}

        <div className="p-3 border-t border-[#E5E6F3] dark:border-[#2D3158]">
          <div
            className={cn(
              'flex items-center gap-3 rounded-xl bg-[#F7F7FC] dark:bg-[#15162B] p-2.5',
              collapsed && 'justify-center p-2'
            )}
          >
            <Avatar name={user?.full_name} src={user?.avatar_url} size="sm" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user?.full_name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-[#15162B]/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 flex w-72 flex-col bg-white dark:bg-[#1D1F3A] h-full shadow-2xl"
            >
              <div className="flex items-center justify-between px-4 h-16 border-b border-[#E5E6F3] dark:border-[#2D3158]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl ai-gradient text-white">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <span className="font-display text-base font-extrabold text-[#15162B] dark:text-white">
                    TeamMate <span className="text-[#6257E8] dark:text-[#A78BFA]">AI</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#25284A]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderSidebarLinks(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E5E6F3] dark:border-[#2D3158] bg-white/85 dark:bg-[#1D1F3A]/85 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-400">
                Your Intelligent Workspace for Smarter Team Collaboration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate('/assistant')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl ai-gradient px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask TeamMate AI
            </button>

            <Tooltip label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] transition-colors"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
              </button>
            </Tooltip>

            {/* Notification Bell */}
            <div className="relative">
              <Tooltip label="Notifications">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileOpen(false);
                  }}
                  className="relative rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              </Tooltip>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between px-2 pb-2 border-b border-[#E5E6F3] dark:border-[#2D3158]">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Notifications</span>
                    <button
                      type="button"
                      onClick={() => navigate('/notifications')}
                      className="text-xs font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E6F3] dark:divide-[#2D3158]">
                    {recentNotifs.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">You&apos;re all caught up!</p>
                    ) : (
                      recentNotifs.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleMarkRead(n)}
                          className={cn(
                            'w-full text-left px-2.5 py-2.5 rounded-xl hover:bg-[#F7F7FC] dark:hover:bg-[#25284A] transition-colors',
                            !n.is_read && 'bg-[#F2F1FE]/60 dark:bg-[#25284A]/60'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {n.title}
                            </span>
                            {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#6257E8] shrink-0" />}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {n.message}
                          </p>
                          <span className="text-[10px] text-slate-400 mt-1 block">
                            {formatDateTime(n.created_at)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] transition-colors"
                aria-label="User menu"
              >
                <Avatar name={user?.full_name} src={user?.avatar_url} size="sm" />
                <span className="hidden md:block text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
                  {user?.full_name}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] shadow-2xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-[#E5E6F3] dark:border-[#2D3158] mb-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.full_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A]"
                  >
                    <Settings className="h-4 w-4" /> Settings & Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
