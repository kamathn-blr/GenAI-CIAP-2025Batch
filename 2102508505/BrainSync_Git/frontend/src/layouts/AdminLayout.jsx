import React from 'react';
import { Outlet, Navigate, NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Users, Flag, History, ArrowLeft, BookOpen } from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';

export const AdminLayout = () => {
  const { user, loading, isAdmin } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingSpinner text="Verifying administrative credentials..." />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  const adminNav = [
    { name: 'Platform Overview', path: '/admin', icon: ShieldAlert, end: true },
    { name: 'User Management', path: '/admin/users', icon: Users },
    { name: 'Moderation Reports', path: '/admin/reports', icon: Flag },
    { name: 'Audit Log Trail', path: '/admin/audit-logs', icon: History },
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col">
      {/* Admin Top Header */}
      <header className="bg-slate-950 border-b border-slate-800 px-6 h-16 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
              BrainSync <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase tracking-widest font-bold">Admin Console</span>
            </span>
          </div>
        </div>

        <Link
          to="/dashboard"
          className="flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-800/80 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Student Dashboard
        </Link>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Admin Navigation Sidebar */}
        <aside className="w-64 border-r border-slate-800 bg-slate-950/40 p-4 space-y-2 shrink-0 hidden md:block">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 mb-3">
            Administration Tools
          </div>
          <nav className="space-y-1">
            {adminNav.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`
                }
              >
                <item.icon className="w-4 h-4" />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* Content View */}
        <main className="flex-1 p-6 lg:p-8 min-w-0 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
