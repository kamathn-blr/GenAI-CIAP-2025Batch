import { useEffect, useState } from 'react';
import { CheckSquare, LayoutGrid, List, Plus, Search } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import { CardSkeleton } from '../components/common/Skeleton';
import KanbanBoard from '../components/tasks/KanbanBoard';
import TaskDetailModal from '../components/tasks/TaskDetailModal';
import { formatDate } from '../utils/format';

export default function TasksPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('kanban');
  const [filters, setFilters] = useState({
    project_id: '',
    priority: '',
    status: '',
    assigned_to: '',
    overdue_only: false,
    search: '',
    sort_by: 'deadline',
  });

  const [selectedTask, setSelectedTask] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTask, setNewTask] = useState({
    project_id: '',
    title: '',
    description: '',
    priority: 'Medium',
    assigned_to: '',
    deadline: '',
  });

  const loadTasks = async () => {
    try {
      const params = new URLSearchParams();
      if (filters.project_id) params.set('project_id', filters.project_id);
      if (filters.priority) params.set('priority', filters.priority);
      if (filters.status) params.set('status', filters.status);
      if (filters.assigned_to) params.set('assigned_to', filters.assigned_to);
      if (filters.overdue_only) params.set('overdue_only', 'true');
      if (filters.search) params.set('search', filters.search);
      params.set('sort_by', filters.sort_by);
      params.set('sort_order', filters.sort_by === 'deadline' ? 'asc' : 'desc');

      const [taskRes, projRes] = await Promise.all([
        api.get(`/tasks?${params.toString()}`),
        api.get('/projects'),
      ]);
      setTasks(taskRes.data || []);
      setProjects(projRes.data || []);
      if ((projRes.data || []).length && !newTask.project_id) {
        setNewTask((prev) => ({ ...prev, project_id: projRes.data[0].id }));
      }
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [filters]);

  const handleMoveTask = async (task, targetStatus) => {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: targetStatus } : t)));
    try {
      const { data } = await api.patch(`/tasks/${task.id}/status`, { status: targetStatus });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? data : t)));
      toast(`Moved "${task.title}" to ${targetStatus}`, 'success');
    } catch (err) {
      setTasks(previous);
      toast(extractErrorMessage(err, 'Failed to move task'), 'error');
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/tasks', {
        ...newTask,
        assigned_to: newTask.assigned_to || null,
        deadline: newTask.deadline ? new Date(`${newTask.deadline}T23:59:00Z`).toISOString() : null,
      });
      setTasks((prev) => [data, ...prev]);
      setCreateOpen(false);
      setNewTask((prev) => ({ ...prev, title: '', description: '', assigned_to: '', deadline: '' }));
      toast('Task created!', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const activeProjectForSelected = projects.find((p) => p.id === selectedTask?.project_id);
  const activeProjectForCreate = projects.find((p) => p.id === newTask.project_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">My Tasks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Filter, prioritize, and drag tasks across Kanban stages
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] p-1">
            <button
              type="button"
              onClick={() => setView('kanban')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${
                view === 'kanban' ? 'bg-[#6257E8] text-white' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${
                view === 'list' ? 'bg-[#6257E8] text-white' : 'text-slate-500'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!projects.length) {
                toast('Create a project first before adding tasks.', 'info');
                return;
              }
              setCreateOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" /> New Task
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className="input-field pl-10"
          />
        </div>
        <select
          value={filters.project_id}
          onChange={(e) => setFilters({ ...filters, project_id: e.target.value })}
          className="input-field"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={filters.priority}
          onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
          className="input-field"
        >
          <option value="">All Priorities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
        <select
          value={filters.assigned_to}
          onChange={(e) => setFilters({ ...filters, assigned_to: e.target.value })}
          className="input-field"
        >
          <option value="">Everyone</option>
          <option value="me">Assigned to Me</option>
          <option value="unassigned">Unassigned</option>
        </select>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 px-2">
          <input
            type="checkbox"
            checked={filters.overdue_only}
            onChange={(e) => setFilters({ ...filters, overdue_only: e.target.checked })}
            className="rounded border-slate-300 text-[#6257E8]"
          />
          Overdue Only
        </label>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No matching tasks"
          description="Try clearing filters or create a new task."
        />
      ) : view === 'kanban' ? (
        <KanbanBoard tasks={tasks} onMoveTask={handleMoveTask} onSelectTask={setSelectedTask} />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E6F3] dark:border-[#2D3158] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E6F3] dark:divide-[#2D3158]">
              {tasks.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => setSelectedTask(t)}
                  className="hover:bg-[#F7F7FC] dark:hover:bg-[#25284A] cursor-pointer"
                >
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{t.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{t.project_name}</td>
                  <td className="px-4 py-3">
                    {t.assignee ? (
                      <div className="flex items-center gap-2">
                        <Avatar name={t.assignee.full_name} size="xs" />
                        <span className="text-xs">{t.assignee.full_name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3"><Badge variant={t.priority}>{t.priority}</Badge></td>
                  <td className="px-4 py-3"><Badge variant={t.status}>{t.status}</Badge></td>
                  <td className={`px-4 py-3 text-xs ${t.is_overdue ? 'text-[#EF4444] font-bold' : 'text-slate-500'}`}>
                    {t.deadline ? formatDate(t.deadline) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <select
            required
            value={newTask.project_id}
            onChange={(e) => setNewTask({ ...newTask, project_id: e.target.value, assigned_to: '' })}
            className="input-field"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Task title"
            value={newTask.title}
            onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
            className="input-field"
          />
          <textarea
            rows={3}
            placeholder="Task description"
            value={newTask.description}
            onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
            className="input-field"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newTask.priority}
              onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
              className="input-field"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
            <select
              value={newTask.assigned_to}
              onChange={(e) => setNewTask({ ...newTask, assigned_to: e.target.value })}
              className="input-field"
            >
              <option value="">Unassigned</option>
              {(activeProjectForCreate?.members || []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user?.full_name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="date"
            value={newTask.deadline}
            onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Task
            </button>
          </div>
        </form>
      </Modal>

      <TaskDetailModal
        task={selectedTask}
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        members={activeProjectForSelected?.members || []}
        isLeader={activeProjectForSelected?.my_team_role === 'Team Leader'}
        onTaskUpdated={(updated) => setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))}
        onTaskDeleted={(deletedId) => setTasks((prev) => prev.filter((t) => t.id !== deletedId))}
      />
    </div>
  );
}
