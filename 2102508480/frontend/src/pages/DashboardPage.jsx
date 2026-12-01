import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import api, { extractErrorMessage } from '../services/api';
import { formatDate, formatDateTime, getGreeting } from '../utils/format';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import { CardSkeleton } from '../components/common/Skeleton';

const PIE_COLORS = ['#94A3B8', '#6257E8', '#8B7CF6', '#22C55E'];

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activity, setActivity] = useState([]);
  const [aiRisks, setAiRisks] = useState(null);
  const [loadingRisks, setLoadingRisks] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [dashRes, projRes, taskRes, actRes] = await Promise.all([
          api.get('/reports/dashboard'),
          api.get('/projects'),
          api.get('/tasks?assigned_to=me'),
          api.get('/notifications/activity?limit=8'),
        ]);
        setDashboard(dashRes.data);
        setProjects(projRes.data || []);
        setTasks(taskRes.data || []);
        setActivity(actRes.data || []);
      } catch {
        // handled cleanly
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleRunRiskInsights = async () => {
    if (!projects.length) return;
    setLoadingRisks(true);
    try {
      const { data } = await api.post('/ai/risk-analysis', { project_id: projects[0].id });
      setAiRisks(data);
    } catch (err) {
      setAiRisks({
        error: extractErrorMessage(err, 'Unable to load AI risk analysis.'),
      });
    } finally {
      setLoadingRisks(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  const kpis = dashboard?.kpis || {};
  const todayStr = new Date().toISOString().slice(0, 10);
  const myPendingTasks = tasks.filter((t) => t.status !== 'Completed');
  const todayTasks = myPendingTasks.filter((t) => t.deadline && t.deadline.slice(0, 10) === todayStr);
  const overdueTasks = myPendingTasks.filter((t) => t.is_overdue);

  const statCards = [
    { label: 'Total Projects', value: kpis.total_projects ?? 0, icon: FolderKanban, color: 'text-[#6257E8] bg-[#EFEFFC] dark:bg-[#25284A]' },
    { label: 'Active Projects', value: kpis.active_projects ?? 0, icon: TrendingUp, color: 'text-[#8B7CF6] bg-violet-100 dark:bg-violet-500/20' },
    { label: 'Assigned to Me', value: kpis.tasks_assigned_to_me ?? 0, icon: ListTodo, color: 'text-sky-600 bg-sky-100 dark:bg-sky-500/20' },
    { label: 'Completed Tasks', value: kpis.completed_tasks ?? 0, icon: CheckCircle2, color: 'text-[#22C55E] bg-emerald-100 dark:bg-emerald-500/20' },
    { label: 'Overdue Tasks', value: kpis.overdue_tasks ?? 0, icon: AlertTriangle, color: 'text-[#EF4444] bg-red-100 dark:bg-red-500/20' },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="card-surface p-6 sm:p-7 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-gradient-to-br from-[#6257E8]/20 to-[#A78BFA]/10 blur-2xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#15162B] dark:text-white">
              {getGreeting()}, {user?.full_name?.split(' ')[0]}!
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Let&apos;s make progress on your projects today.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="btn-secondary"
            >
              View Projects
            </button>
            <button
              type="button"
              onClick={() => navigate('/assistant')}
              className="btn-primary ai-gradient shadow-glow"
            >
              <Sparkles className="h-4 w-4" />
              Open AI Assistant
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card-surface p-4 flex items-center justify-between hover:-translate-y-0.5">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{card.value}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${card.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Weekly Productivity</h2>
              <p className="text-xs text-slate-500">Tasks created vs completed over the last 7 days</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard?.weekly_productivity || []}>
                <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#94A3B8" fontSize={12} />
                <RechartsTooltip />
                <Bar dataKey="created" name="Created" fill="#A78BFA" radius={[6, 6, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#6257E8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Task Status Distribution</h2>
          <p className="text-xs text-slate-500 mb-3">Across all accessible projects</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dashboard?.status_distribution || []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {(dashboard?.status_distribution || []).map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {(dashboard?.status_distribution || []).map((item, idx) => (
              <div key={item.name} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                <span className="truncate">{item.name}:</span>
                <span className="font-bold">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* My Projects + My Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">My Projects</h2>
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline"
            >
              All projects <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {projects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Create a team in Team Workspace and start your first project."
              action={
                <button type="button" onClick={() => navigate('/teams')} className="btn-primary">
                  Go to Team Workspace
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {projects.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-4 hover:border-[#6257E8]/60 cursor-pointer transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</h3>
                    <Badge variant={p.status}>{p.status}</Badge>
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-[#EFEFFC] dark:bg-[#25284A] overflow-hidden">
                      <div
                        className="h-full rounded-full ai-gradient transition-all duration-300"
                        style={{ width: `${p.stats?.completion_percentage || 0}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {p.stats?.completion_percentage || 0}%
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex -space-x-2">
                      {(p.members || []).slice(0, 4).map((m) => (
                        <Avatar key={m.id} name={m.user?.full_name} src={m.user?.avatar_url} size="xs" />
                      ))}
                    </div>
                    <span>Due {p.deadline ? formatDate(p.deadline) : 'TBD'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* My Tasks Summary */}
        <div className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">My Tasks</h2>
            <button
              type="button"
              onClick={() => navigate('/tasks')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline"
            >
              Open board <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#F7F7FC] dark:bg-[#15162B] p-2.5">
              <p className="text-lg font-extrabold text-slate-900 dark:text-white">{todayTasks.length}</p>
              <p className="text-[11px] text-slate-500">Due Today</p>
            </div>
            <div className="rounded-xl bg-[#F7F7FC] dark:bg-[#15162B] p-2.5">
              <p className="text-lg font-extrabold text-[#6257E8] dark:text-[#A78BFA]">{myPendingTasks.length}</p>
              <p className="text-[11px] text-slate-500">Upcoming / Open</p>
            </div>
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 p-2.5">
              <p className="text-lg font-extrabold text-[#EF4444]">{overdueTasks.length}</p>
              <p className="text-[11px] text-[#EF4444]">Overdue</p>
            </div>
          </div>

          {myPendingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No open tasks assigned to you.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {myPendingTasks.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  onClick={() => navigate('/tasks')}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] px-3.5 py-2.5 hover:bg-[#F7F7FC] dark:hover:bg-[#25284A] cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{t.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{t.project_name}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={t.priority}>{t.priority}</Badge>
                    {t.is_overdue && <Badge variant="Critical">Overdue</Badge>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Deadlines, Activity, AI Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white mb-4">
            <CalendarClock className="h-4 w-4 text-[#6257E8]" /> Upcoming Deadlines
          </h2>
          {(dashboard?.upcoming_deadlines || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No upcoming deadlines scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {dashboard.upcoming_deadlines.slice(0, 5).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 text-xs border-b border-[#E5E6F3] dark:border-[#2D3158] pb-2 last:border-none">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{d.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{d.project_name} · {d.assignee_name}</p>
                  </div>
                  <span className={`font-semibold shrink-0 ${d.is_overdue ? 'text-[#EF4444]' : 'text-slate-600 dark:text-slate-300'}`}>
                    {formatDate(d.deadline)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Recent Team Activity</h2>
          {activity.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No team activity recorded yet.</p>
          ) : (
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {activity.map((item) => (
                <div key={item.id} className="text-xs border-l-2 border-[#8B7CF6] pl-3 py-0.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    {item.actor_name}: <span className="font-normal text-slate-600 dark:text-slate-300">{item.description}</span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{formatDateTime(item.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface p-5 flex flex-col justify-between bg-gradient-to-br from-white to-[#F2F1FE] dark:from-[#1D1F3A] dark:to-[#25284A]">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-[#6257E8]" /> AI Insights
              </h2>
              {projects.length > 0 && (
                <button
                  type="button"
                  onClick={handleRunRiskInsights}
                  disabled={loadingRisks}
                  className="text-xs font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline"
                >
                  {loadingRisks ? 'Analyzing...' : 'Analyze Risks'}
                </button>
              )}
            </div>

            {!aiRisks ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Run AI Risk Detection on your active project to uncover schedule bottlenecks, overdue risks, and workload imbalances powered by Gemini.
              </p>
            ) : aiRisks.error ? (
              <p className="text-xs text-[#EF4444]">{aiRisks.error}</p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{aiRisks.overall_health}</p>
                {(aiRisks.risks || []).slice(0, 3).map((r, i) => (
                  <div key={i} className="rounded-xl bg-white/80 dark:bg-[#15162B]/60 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{r.title}</span>
                      <Badge variant={r.severity}>{r.severity}</Badge>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">{r.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/assistant')}
            className="btn-primary w-full mt-4 ai-gradient"
          >
            <Sparkles className="h-4 w-4" /> Chat with TeamMate AI
          </button>
        </div>
      </div>
    </div>
  );
}
