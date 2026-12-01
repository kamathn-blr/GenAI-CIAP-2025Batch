import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  Flag,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import Modal from '../components/common/Modal';
import { CardSkeleton } from '../components/common/Skeleton';
import KanbanBoard from '../components/tasks/KanbanBoard';
import TaskDetailModal from '../components/tasks/TaskDetailModal';
import { formatDate } from '../utils/format';

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedTask, setSelectedTask] = useState(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    priority: 'Medium',
    assigned_to: '',
    deadline: '',
    estimated_effort_hours: '',
  });
  const [milestoneModal, setMilestoneModal] = useState({ open: false, title: '', description: '', due_date: '' });
  const [editProjectModal, setEditProjectModal] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const loadProject = async () => {
    try {
      const [projRes, taskRes] = await Promise.all([
        api.get(`/projects/${projectId}`),
        api.get(`/tasks?project_id=${projectId}`),
      ]);
      setProject(projRes.data);
      setTasks(taskRes.data || []);
      setEditForm({
        name: projRes.data.name,
        description: projRes.data.description || '',
        status: projRes.data.status,
        priority: projRes.data.priority,
        deadline: projRes.data.deadline ? projRes.data.deadline.slice(0, 10) : '',
      });
    } catch (err) {
      toast(extractErrorMessage(err, 'Could not load project'), 'error');
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProject();
  }, [projectId]);

  const handleMoveTask = async (task, newStatus) => {
    const previousTasks = tasks;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)));
    try {
      const { data } = await api.patch(`/tasks/${task.id}/status`, { status: newStatus });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? data : t)));
      loadProject();
    } catch (err) {
      setTasks(previousTasks);
      toast(extractErrorMessage(err, 'Could not update task status'), 'error');
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        project_id: projectId,
        title: newTask.title,
        description: newTask.description || null,
        priority: newTask.priority,
        assigned_to: newTask.assigned_to || null,
        deadline: newTask.deadline ? new Date(`${newTask.deadline}T23:59:00Z`).toISOString() : null,
        estimated_effort_hours: newTask.estimated_effort_hours ? Number(newTask.estimated_effort_hours) : null,
      };
      const { data } = await api.post('/tasks', payload);
      setTasks((prev) => [data, ...prev]);
      setTaskModalOpen(false);
      setNewTask({ title: '', description: '', priority: 'Medium', assigned_to: '', deadline: '', estimated_effort_hours: '' });
      toast('Task created!', 'success');
      loadProject();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleCreateMilestone = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/projects/${projectId}/milestones`, {
        title: milestoneModal.title,
        description: milestoneModal.description || null,
        due_date: milestoneModal.due_date ? new Date(`${milestoneModal.due_date}T23:59:00Z`).toISOString() : null,
      });
      toast('Milestone added!', 'success');
      setMilestoneModal({ open: false, title: '', description: '', due_date: '' });
      loadProject();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const toggleMilestone = async (ms) => {
    try {
      await api.patch(`/projects/${projectId}/milestones/${ms.id}`, { is_completed: !ms.is_completed });
      loadProject();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleUpdateProject = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/projects/${projectId}`, {
        name: editForm.name,
        description: editForm.description,
        status: editForm.status,
        priority: editForm.priority,
        deadline: editForm.deadline ? new Date(`${editForm.deadline}T23:59:00Z`).toISOString() : null,
      });
      toast('Project updated!', 'success');
      setEditProjectModal(false);
      loadProject();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleDeleteProject = async () => {
    try {
      await api.delete(`/projects/${projectId}`);
      toast('Project deleted', 'success');
      navigate('/projects');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  if (loading || !project) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const isLeader = project.my_team_role === 'Team Leader';

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/projects')}
        className="btn-ghost px-2 py-1 text-xs"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
      </button>

      {/* Project Header Card */}
      <div className="card-surface p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6257E8] dark:text-[#A78BFA]">
                {project.category}
              </span>
              <Badge variant={project.status}>{project.status}</Badge>
              <Badge variant={project.priority}>{project.priority}</Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {project.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
              {project.description || 'No project description yet.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-500">
              <span>Team: <strong>{project.team_name}</strong></span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                Deadline: <strong>{project.deadline ? formatDate(project.deadline) : 'Unspecified'}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span>Members:</span>
                <div className="flex -space-x-2">
                  {(project.members || []).map((m) => (
                    <Avatar key={m.id} name={m.user?.full_name} src={m.user?.avatar_url} size="xs" />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate(`/assistant?projectId=${project.id}`)}
              className="btn-primary ai-gradient"
            >
              <Sparkles className="h-4 w-4" /> AI Workspace
            </button>
            <button type="button" onClick={() => setTaskModalOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add Task
            </button>
            {isLeader && (
              <>
                <button type="button" onClick={() => setEditProjectModal(true)} className="btn-secondary">
                  <Edit3 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setDeleteConfirm(true)} className="btn-ghost text-[#EF4444]">
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Stats strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3 pt-5 border-t border-[#E5E6F3] dark:border-[#2D3158]">
          <div>
            <p className="text-xs text-slate-500">Completion</p>
            <p className="text-xl font-extrabold text-[#6257E8] dark:text-[#A78BFA]">
              {project.stats?.completion_percentage || 0}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Tasks</p>
            <p className="text-xl font-extrabold text-slate-900 dark:text-white">{project.stats?.total_tasks || 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">In Progress</p>
            <p className="text-xl font-extrabold text-slate-900 dark:text-white">{project.stats?.in_progress_tasks || 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Completed</p>
            <p className="text-xl font-extrabold text-[#22C55E]">{project.stats?.completed_tasks || 0}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Overdue</p>
            <p className="text-xl font-extrabold text-[#EF4444]">{project.stats?.overdue_tasks || 0}</p>
          </div>
        </div>
      </div>

      {/* Milestones */}
      <div className="card-surface p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Flag className="h-4 w-4 text-[#6257E8]" /> Project Milestones
          </h2>
          {isLeader && (
            <button
              type="button"
              onClick={() => setMilestoneModal({ open: true, title: '', description: '', due_date: '' })}
              className="btn-secondary py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Milestone
            </button>
          )}
        </div>
        {(project.milestones || []).length === 0 ? (
          <p className="text-xs text-slate-400">No milestones yet. Use AI Project Planner or add one manually.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {project.milestones.map((ms) => (
              <div
                key={ms.id}
                onClick={() => isLeader && toggleMilestone(ms)}
                className={`rounded-xl border p-3.5 transition-all ${
                  isLeader ? 'cursor-pointer' : ''
                } ${
                  ms.is_completed
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                    : 'border-[#E5E6F3] dark:border-[#2D3158]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`text-sm font-semibold ${ms.is_completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                    {ms.title}
                  </span>
                  <CheckCircle2 className={`h-4 w-4 shrink-0 ${ms.is_completed ? 'text-[#22C55E]' : 'text-slate-300'}`} />
                </div>
                {ms.description && <p className="text-xs text-slate-500 mt-1">{ms.description}</p>}
                <p className="text-[11px] text-slate-400 mt-2">
                  Due: {ms.due_date ? formatDate(ms.due_date) : 'TBD'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Kanban Board */}
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
          Kanban Board <span className="text-xs font-normal text-slate-400">(drag cards between columns)</span>
        </h2>
        <KanbanBoard tasks={tasks} onMoveTask={handleMoveTask} onSelectTask={setSelectedTask} />
      </div>

      {/* Create Task Modal */}
      <Modal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} title="Create Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Task Title</label>
            <input
              type="text"
              required
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              placeholder="e.g. Build Login Page"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Description</label>
            <textarea
              rows={3}
              value={newTask.description}
              onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Priority</label>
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
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Assign To</label>
              <select
                value={newTask.assigned_to}
                onChange={(e) => setNewTask({ ...newTask, assigned_to: e.target.value })}
                className="input-field"
              >
                <option value="">Unassigned</option>
                {(project.members || []).map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.user?.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Deadline</label>
              <input
                type="date"
                value={newTask.deadline}
                onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Est. Hours</label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={newTask.estimated_effort_hours}
                onChange={(e) => setNewTask({ ...newTask, estimated_effort_hours: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTaskModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Task
            </button>
          </div>
        </form>
      </Modal>

      {/* Milestone Modal */}
      <Modal
        open={milestoneModal.open}
        onClose={() => setMilestoneModal({ ...milestoneModal, open: false })}
        title="Add Project Milestone"
      >
        <form onSubmit={handleCreateMilestone} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Milestone title"
            value={milestoneModal.title}
            onChange={(e) => setMilestoneModal({ ...milestoneModal, title: e.target.value })}
            className="input-field"
          />
          <textarea
            rows={2}
            placeholder="Description"
            value={milestoneModal.description}
            onChange={(e) => setMilestoneModal({ ...milestoneModal, description: e.target.value })}
            className="input-field"
          />
          <input
            type="date"
            value={milestoneModal.due_date}
            onChange={(e) => setMilestoneModal({ ...milestoneModal, due_date: e.target.value })}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMilestoneModal({ ...milestoneModal, open: false })} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Add Milestone
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Project Modal */}
      <Modal open={editProjectModal} onClose={() => setEditProjectModal(false)} title="Edit Project">
        <form onSubmit={handleUpdateProject} className="space-y-4">
          <input
            type="text"
            required
            value={editForm.name || ''}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            className="input-field"
          />
          <textarea
            rows={3}
            value={editForm.description || ''}
            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            className="input-field"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={editForm.status || 'Active'}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              className="input-field"
            >
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
            </select>
            <select
              value={editForm.priority || 'Medium'}
              onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
              className="input-field"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
          <input
            type="date"
            value={editForm.deadline || ''}
            onChange={(e) => setEditForm({ ...editForm, deadline: e.target.value })}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditProjectModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Project
            </button>
          </div>
        </form>
      </Modal>

      <TaskDetailModal
        task={selectedTask}
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        members={project.members || []}
        isLeader={isLeader}
        onTaskUpdated={(updated) => {
          setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          loadProject();
        }}
        onTaskDeleted={(deletedId) => {
          setTasks((prev) => prev.filter((t) => t.id !== deletedId));
          loadProject();
        }}
      />

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDeleteProject}
        title="Delete Project"
        description={`Are you sure you want to delete "${project.name}" and all of its tasks?`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}
