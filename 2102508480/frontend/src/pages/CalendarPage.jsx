import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Badge from '../components/common/Badge';
import TaskDetailModal from '../components/tasks/TaskDetailModal';
import { formatDate } from '../utils/format';

const PRIORITY_COLORS = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  Medium: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/30',
  High: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/30',
  Critical: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-200 dark:border-red-500/30',
};

export default function CalendarPage() {
  const { toast } = useToast();
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(new Date());
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selectedTask, setSelectedTask] = useState(null);

  const loadData = async () => {
    try {
      const [taskRes, projRes] = await Promise.all([api.get('/tasks?page_size=250'), api.get('/projects')]);
      setTasks(taskRes.data || []);
      setProjects(projRes.data || []);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const shiftDate = (delta) => {
    const next = new Date(cursor);
    if (view === 'month') next.setMonth(month + delta);
    else if (view === 'week') next.setDate(cursor.getDate() + delta * 7);
    else next.setDate(cursor.getDate() + delta);
    setCursor(next);
  };

  const monthDays = () => {
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const totalCells = 42;
    const days = [];
    for (let i = 0; i < totalCells; i++) {
      days.push(new Date(year, month, 1 - startOffset + i));
    }
    return days;
  };

  const weekDays = () => {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - cursor.getDay());
    return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  };

  const itemsForDay = (dateObj) => {
    const iso = dateObj.toISOString().slice(0, 10);
    const dayTasks = tasks.filter((t) => t.deadline && t.deadline.slice(0, 10) === iso);
    const dayProjects = projects.filter((p) => p.deadline && p.deadline.slice(0, 10) === iso);
    const dayMilestones = projects.flatMap((p) =>
      (p.milestones || [])
        .filter((m) => m.due_date && m.due_date.slice(0, 10) === iso)
        .map((m) => ({ ...m, projectName: p.name }))
    );
    return { dayTasks, dayProjects, dayMilestones };
  };

  const activeProjForSelected = projects.find((p) => p.id === selectedTask?.project_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Schedule & Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track project deadlines, task due dates, and milestones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] p-1">
            {['month', 'week', 'day'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setView(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  view === m ? 'bg-[#6257E8] text-white' : 'text-slate-500'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 card-surface px-2 py-1">
            <button type="button" onClick={() => shiftDate(-1)} className="btn-ghost p-1.5">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-bold text-slate-800 dark:text-slate-100 min-w-[130px] text-center">
              {cursor.toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric',
                ...(view === 'day' ? { day: 'numeric' } : {}),
              })}
            </span>
            <button type="button" onClick={() => shiftDate(1)} className="btn-ghost p-1.5">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {view === 'month' && (
        <div className="card-surface overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#E5E6F3] dark:border-[#2D3158] bg-[#F7F7FC] dark:bg-[#15162B] text-center text-xs font-bold text-slate-500 py-2.5">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDays().map((d, idx) => {
              const { dayTasks, dayProjects, dayMilestones } = itemsForDay(d);
              const isCurrentMonth = d.getMonth() === month;
              const isToday = d.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={idx}
                  className={`min-h-[110px] border-b border-r border-[#E5E6F3] dark:border-[#2D3158] p-2 ${
                    !isCurrentMonth ? 'bg-slate-50/60 dark:bg-[#15162B]/40 opacity-60' : ''
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`text-xs font-semibold h-6 w-6 flex items-center justify-center rounded-full ${
                        isToday ? 'bg-[#6257E8] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d.getDate()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayProjects.map((p) => (
                      <div
                        key={`p-${p.id}`}
                        className="truncate rounded-md bg-violet-100 dark:bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 dark:text-violet-200"
                      >
                        Project Due: {p.name}
                      </div>
                    ))}
                    {dayMilestones.map((m) => (
                      <div
                        key={`m-${m.id}`}
                        className="truncate rounded-md bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1"
                      >
                        <Flag className="h-2.5 w-2.5 shrink-0" /> {m.title}
                      </div>
                    ))}
                    {dayTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTask(t)}
                        className={`w-full text-left truncate rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                          PRIORITY_COLORS[t.priority]
                        }`}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays().map((d, idx) => {
            const { dayTasks, dayProjects } = itemsForDay(d);
            return (
              <div key={idx} className="card-surface p-3 min-h-[260px] space-y-2">
                <p className="text-xs font-bold text-slate-800 dark:text-white border-b border-[#E5E6F3] dark:border-[#2D3158] pb-2">
                  {d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                </p>
                {dayProjects.map((p) => (
                  <div key={p.id} className="rounded-lg bg-violet-100 dark:bg-violet-500/20 p-2 text-xs font-bold text-violet-700 dark:text-violet-200">
                    Project Due: {p.name}
                  </div>
                ))}
                {dayTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTask(t)}
                    className={`rounded-lg border p-2 text-xs cursor-pointer ${PRIORITY_COLORS[t.priority]}`}
                  >
                    <p className="font-semibold">{t.title}</p>
                    <p className="text-[10px] opacity-80">{t.status}</p>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {view === 'day' && (
        <div className="card-surface p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#6257E8]" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Schedule for {formatDate(cursor.toISOString())}
            </h2>
          </div>
          {(() => {
            const { dayTasks, dayProjects, dayMilestones } = itemsForDay(cursor);
            if (!dayTasks.length && !dayProjects.length && !dayMilestones.length) {
              return <p className="text-sm text-slate-500 py-8 text-center">No tasks or deadlines scheduled for this day.</p>;
            }
            return (
              <div className="space-y-3">
                {dayProjects.map((p) => (
                  <div key={p.id} className="rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30 p-4">
                    <span className="text-xs font-bold text-violet-700 dark:text-violet-300">PROJECT SUBMISSION DEADLINE</span>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{p.name}</p>
                  </div>
                ))}
                {dayTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTask(t)}
                    className="flex items-center justify-between rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-4 hover:border-[#6257E8] cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{t.title}</p>
                      <p className="text-xs text-slate-500">{t.project_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={t.priority}>{t.priority}</Badge>
                      <Badge variant={t.status}>{t.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      <TaskDetailModal
        task={selectedTask}
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        members={activeProjForSelected?.members || []}
        isLeader={activeProjForSelected?.my_team_role === 'Team Leader'}
        onTaskUpdated={(updated) => setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))}
        onTaskDeleted={(deletedId) => setTasks((prev) => prev.filter((t) => t.id !== deletedId))}
      />
    </div>
  );
}
