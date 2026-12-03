import React, { useState, useEffect } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import {
  CheckSquare,
  Clock,
  AlertTriangle,
  BookOpen,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Plus
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { getDashboardStats } from '../services/dashboardService.js';
import { updateTaskStatus } from '../services/taskService.js';
import toast from 'react-hot-toast';

const PRIORITY_COLORS = {
  Critical: '#ef4444',
  High: '#f97316',
  Medium: '#6366f1',
  Low: '#10b981',
};

export default function Dashboard() {
  const { openAITaskModal } = useOutletContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const data = await getDashboardStats();
      setData(data);
    } catch (err) {
      toast.error('Failed to load dashboard statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();

    // Listen for custom event when tasks/assignments are added
    const handleRefresh = () => fetchDashboardData();
    window.addEventListener('task-created', handleRefresh);
    return () => window.removeEventListener('task-created', handleRefresh);
  }, []);

  const handleToggleTaskStatus = async (taskId) => {
    try {
      const task = data?.today_tasks?.find(t => t.id === taskId);
      const updated = await updateTaskStatus(taskId, task?.status || 'Pending');
      fetchDashboardData();
      toast.success(`Task marked as ${updated.status}`);
    } catch (err) {
      toast.error('Failed to update task');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  const stats = data?.stats || {
    total_tasks: 0,
    completed_tasks: 0,
    pending_tasks: 0,
    overdue_tasks: 0,
    upcoming_assignments_count: 0,
    completion_rate: 0,
  };

  const statCards = [
    {
      title: 'Total Tasks',
      value: stats.total_tasks,
      icon: CheckSquare,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    },
    {
      title: 'Completed',
      value: stats.completed_tasks,
      icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      title: 'Pending Tasks',
      value: stats.pending_tasks,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/40',
    },
    {
      title: 'Overdue Tasks',
      value: stats.overdue_tasks,
      icon: AlertTriangle,
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-50 dark:bg-red-950/40',
    },
    {
      title: 'Upcoming Assignments',
      value: stats.upcoming_assignments_count,
      icon: BookOpen,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-50 dark:bg-violet-950/40',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Welcome & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Student Productivity Dashboard
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time deadline tracking, smart prioritization, and AI study recommendations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={openAITaskModal}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 transition-all"
          >
            <Sparkles className="h-4 w-4" />
            Quick AI Task
          </button>
          <Link
            to="/assignments"
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Assignment
          </Link>
        </div>
      </div>

      {/* AI Daily Suggestion Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/80 p-5 shadow-sm dark:border-indigo-950/80 dark:from-indigo-950/30 dark:via-slate-900 dark:to-violet-950/30">
        <div className="flex items-start gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Daily AI Productivity Suggestion
              </span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                Gemini Powered
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
              {data?.daily_suggestion}
            </p>
          </div>
        </div>
      </div>

      {/* 5 Real Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.title}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.bg}`}>
                  <Icon className={`h-4 w-4 ${card.color}`} />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Middle Grid: Today's Tasks & Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Tasks */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today's Action Items
              </h3>
            </div>
            <Link to="/tasks" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              View all
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {(!data?.today_tasks || data.today_tasks.length === 0) ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                No tasks scheduled for today. Create one or plan ahead!
              </div>
            ) : (
              data.today_tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-3 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => handleToggleTaskStatus(task.id)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        task.status === 'Completed'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {task.status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                    <div className="truncate">
                      <p
                        className={`text-xs font-medium truncate ${
                          task.status === 'Completed'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {task.title}
                      </p>
                      <span className="text-[10px] text-slate-400">{task.subject}</span>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                      task.priority === 'Critical'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                        : task.priority === 'High'
                        ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {task.priority}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Deadlines
              </h3>
            </div>
            <Link to="/calendar" className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400">
              Calendar view
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {(!data?.upcoming_deadlines || data.upcoming_deadlines.length === 0) ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                No approaching deadlines found. Enjoy the free time!
              </div>
            ) : (
              data.upcoming_deadlines.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="truncate mr-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {item.type}
                      </span>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400">{item.subject}</span>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {new Date(item.deadline).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                    {item.urgency && (
                      <span
                        className={`inline-block rounded-full px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                          item.urgency === 'today'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                            : item.urgency === 'within_3_days'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {item.urgency.replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Productivity Bar Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly Completion Activity
              </h3>
              <p className="text-xs text-slate-400">Tasks completed over the last 7 days</p>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weekly_productivity || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.15} />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '8px',
                    border: 'none',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="completed" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Priority Distribution Pie Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Priority Breakdown
            </h3>
            <p className="text-xs text-slate-400">Pending tasks by severity</p>
          </div>

          <div className="h-48 w-full flex items-center justify-center">
            {(!data?.priority_distribution || data.priority_distribution.every(p => p.value === 0)) ? (
              <p className="text-xs text-slate-400">No pending tasks to analyze</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.priority_distribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={4}
                  >
                    {data.priority_distribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PRIORITY_COLORS[entry.name] || '#94a3b8'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '8px',
                      border: 'none',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {Object.entries(PRIORITY_COLORS).map(([prio, color]) => (
              <div key={prio} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-slate-600 dark:text-slate-400">{prio}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
