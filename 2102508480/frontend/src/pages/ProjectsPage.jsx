import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, FolderKanban, Plus, Search } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import { CardSkeleton } from '../components/common/Skeleton';
import { formatDate } from '../utils/format';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'Software Engineering',
    team_id: '',
    priority: 'Medium',
    status: 'Active',
    start_date: '',
    deadline: '',
  });

  const loadData = async () => {
    try {
      const [projRes, teamRes] = await Promise.all([api.get('/projects'), api.get('/teams')]);
      setProjects(projRes.data || []);
      const leaderTeams = (teamRes.data || []).filter((t) => t.my_role === 'Team Leader');
      setTeams(teamRes.data || []);
      if (leaderTeams.length && !form.team_id) {
        setForm((prev) => ({ ...prev, team_id: leaderTeams[0].id }));
      }
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        start_date: form.start_date ? new Date(`${form.start_date}T00:00:00Z`).toISOString() : null,
        deadline: form.deadline ? new Date(`${form.deadline}T23:59:00Z`).toISOString() : null,
      };
      const { data } = await api.post('/projects', payload);
      toast(`Project "${data.name}" created!`, 'success');
      setCreateOpen(false);
      navigate(`/projects/${data.id}`);
    } catch (err) {
      toast(extractErrorMessage(err, 'Failed to create project'), 'error');
    }
  };

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus = !statusFilter || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const leaderTeams = teams.filter((t) => t.my_role === 'Team Leader');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            My Projects
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track milestones, progress, and team execution across your workspaces
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (leaderTeams.length === 0) {
              toast('Create a team (as Team Leader) in Team Workspace first.', 'info');
              navigate('/teams');
              return;
            }
            setCreateOpen(true);
          }}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" /> New Project
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="input-field pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field sm:w-48"
        >
          <option value="">All Statuses</option>
          <option value="Planning">Planning</option>
          <option value="Active">Active</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Create a new project or adjust your search filters."
          action={
            <button type="button" onClick={() => navigate('/teams')} className="btn-secondary">
              Manage Teams
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((project) => (
            <div
              key={project.id}
              onClick={() => navigate(`/projects/${project.id}`)}
              className="card-surface p-5 flex flex-col justify-between cursor-pointer hover:border-[#6257E8] hover:-translate-y-0.5 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6257E8] dark:text-[#A78BFA]">
                    {project.category}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={project.priority}>{project.priority}</Badge>
                    <Badge variant={project.status}>{project.status}</Badge>
                  </div>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white line-clamp-1">
                  {project.name}
                </h2>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[32px]">
                  {project.description || 'No description provided.'}
                </p>
              </div>

              <div className="mt-5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500">
                      Progress ({project.stats?.completed_tasks || 0}/{project.stats?.total_tasks || 0} tasks)
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {project.stats?.completion_percentage || 0}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EFEFFC] dark:bg-[#25284A] overflow-hidden">
                    <div
                      className="h-full rounded-full ai-gradient"
                      style={{ width: `${project.stats?.completion_percentage || 0}%` }}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E6F3] dark:border-[#2D3158] flex items-center justify-between">
                  <div className="flex -space-x-2">
                    {(project.members || []).slice(0, 4).map((m) => (
                      <Avatar key={m.id} name={m.user?.full_name} src={m.user?.avatar_url} size="xs" />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    {project.deadline ? formatDate(project.deadline) : 'No deadline'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Project" maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Project Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Hospital Management System"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Project goals, scope, and deliverables..."
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Team</label>
              <select
                required
                value={form.team_id}
                onChange={(e) => setForm({ ...form, team_id: e.target.value })}
                className="input-field"
              >
                {leaderTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Category</label>
              <input
                type="text"
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="input-field"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input-field"
              >
                <option value="Planning">Planning</option>
                <option value="Active">Active</option>
                <option value="On Hold">On Hold</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Start Date</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Submission Deadline
              </label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Project
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
