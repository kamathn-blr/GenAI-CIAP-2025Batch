import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import {
  ShieldAlert,
  Users,
  BookOpen,
  FileText,
  Download,
  ThumbsUp,
  Flag,
  ArrowRight,
  History,
  Activity,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const AdminDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/stats')
      .then((res) => {
        if (res.data.success) {
          setStats(res.data.stats);
        }
      })
      .catch((err) => console.error('Admin stats error:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <LoadingSpinner text="Compiling platform metrics..." />
      </div>
    );
  }

  const kpis = [
    {
      title: 'Enrolled Students',
      value: stats?.totalUsers || 0,
      icon: Users,
      color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
      link: '/admin/users',
    },
    {
      title: 'Active Study Circles',
      value: stats?.totalGroups || 0,
      icon: BookOpen,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      link: '/groups',
    },
    {
      title: 'Academic Resources',
      value: stats?.totalResources || 0,
      icon: FileText,
      color: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
      link: '/resources',
    },
    {
      title: 'Total Note Downloads',
      value: stats?.totalDownloads || 0,
      icon: Download,
      color: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
      link: '/resources',
    },
    {
      title: 'Community Karma / Votes',
      value: stats?.totalUpvotes || 0,
      icon: ThumbsUp,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      title: 'Pending Moderation',
      value: stats?.pendingReports || 0,
      icon: Flag,
      color: stats?.pendingReports > 0
        ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
        : 'text-slate-400 bg-slate-500/10 border-slate-500/20',
      link: '/admin/reports',
      alert: stats?.pendingReports > 0,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Activity className="w-7 h-7 text-amber-400" />
            Platform Control & Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Real-time status of academic circles, resource downloads, moderation flags, and audit security.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Local Cluster Healthy
          </span>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={idx}
              className={`p-6 rounded-2xl bg-slate-900 border ${kpi.color.split(' ')[2]} flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {kpi.title}
                </span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${kpi.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-4 flex items-baseline justify-between">
                <p className="text-3xl font-black text-white">{kpi.value}</p>
                {kpi.link && (
                  <Link
                    to={kpi.link}
                    className="text-xs font-bold text-slate-400 hover:text-amber-400 flex items-center gap-1 transition-colors"
                  >
                    View <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Administration Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          to="/admin/users"
          className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-1">User Directory</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Manage student registrations, grant administrative privileges, or suspend abusive accounts.
          </p>
        </Link>

        <Link
          to="/admin/reports"
          className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-amber-500/50 transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Flag className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-1">Moderation Queue</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Review reported documents, check plagiarism flags, and resolve or dismiss complaints.
          </p>
        </Link>

        <Link
          to="/admin/audit-logs"
          className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <History className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-1">Audit Trail</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Inspect immutable administrative activity logs with timestamp, origin IP, and action payload.
          </p>
        </Link>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
