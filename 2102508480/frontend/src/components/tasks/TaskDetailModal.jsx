import { useEffect, useState } from 'react';
import { Send, Trash2, Clock, MessageSquare } from 'lucide-react';
import Modal from '../common/Modal';
import Badge from '../common/Badge';
import Avatar from '../common/Avatar';
import ConfirmDialog from '../common/ConfirmDialog';
import api, { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';

export default function TaskDetailModal({
  task,
  open,
  onClose,
  members = [],
  isLeader = true,
  onTaskUpdated,
  onTaskDeleted,
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'To Do',
    priority: 'Medium',
    assigned_to: '',
    deadline: '',
    estimated_effort_hours: '',
    actual_effort_hours: '',
  });
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (task && open) {
      setForm({
        title: task.title || '',
        description: task.description || '',
        status: task.status || 'To Do',
        priority: task.priority || 'Medium',
        assigned_to: task.assigned_to || '',
        deadline: task.deadline ? task.deadline.slice(0, 10) : '',
        estimated_effort_hours: task.estimated_effort_hours ?? '',
        actual_effort_hours: task.actual_effort_hours ?? '',
      });
      api
        .get(`/tasks/${task.id}/comments`)
        .then((res) => setComments(res.data || []))
        .catch(() => setComments([]));
    }
  }, [task, open]);

  if (!task) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description || null,
        status: form.status,
        priority: form.priority,
        estimated_effort_hours: form.estimated_effort_hours !== '' ? Number(form.estimated_effort_hours) : null,
        actual_effort_hours: form.actual_effort_hours !== '' ? Number(form.actual_effort_hours) : null,
      };
      if (isLeader) {
        payload.assigned_to = form.assigned_to || null;
        payload.deadline = form.deadline ? new Date(`${form.deadline}T23:59:00Z`).toISOString() : null;
      }
      const { data } = await api.put(`/tasks/${task.id}`, payload);
      toast('Task updated!', 'success');
      onTaskUpdated(data);
      onClose();
    } catch (err) {
      toast(extractErrorMessage(err, 'Failed to update task'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const { data } = await api.post(`/tasks/${task.id}/comments`, { content: commentText.trim() });
      setComments((prev) => [...prev, data]);
      setCommentText('');
      toast('Comment added', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/tasks/${task.id}`);
      toast('Task deleted', 'success');
      setConfirmDelete(false);
      onTaskDeleted(task.id);
      onClose();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Task Details"
        subtitle={task.project_name ? `Project: ${task.project_name}` : undefined}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={form.status}>{form.status}</Badge>
            <Badge variant={form.priority}>{form.priority}</Badge>
            {task.is_overdue && (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-[#EF4444]">
                Overdue
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
              placeholder="Add detailed acceptance criteria or notes..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input-field"
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
              </select>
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
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Assigned Member {!isLeader && '(Leader only)'}
              </label>
              <select
                disabled={!isLeader}
                value={form.assigned_to}
                onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                className="input-field disabled:opacity-60"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.user?.full_name || m.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Deadline {!isLeader && '(Leader only)'}
              </label>
              <input
                type="date"
                disabled={!isLeader}
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="input-field disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Estimated Effort (hrs)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={form.estimated_effort_hours}
                onChange={(e) => setForm({ ...form, estimated_effort_hours: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Actual Effort (hrs)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={form.actual_effort_hours}
                onChange={(e) => setForm({ ...form, actual_effort_hours: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="btn-ghost text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>

        {/* Comments Section */}
        <div className="mt-6 pt-5 border-t border-[#E5E6F3] dark:border-[#2D3158]">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-3">
            <MessageSquare className="h-4 w-4 text-[#6257E8]" /> Comments ({comments.length})
          </h3>
          <div className="space-y-3 max-h-52 overflow-y-auto pr-1 mb-3">
            {comments.length === 0 ? (
              <p className="text-xs text-slate-400">No comments yet. Start the discussion below.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5 rounded-xl bg-[#F7F7FC] dark:bg-[#15162B] p-3">
                  <Avatar name={c.author?.full_name} src={c.author?.avatar_url} size="xs" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {c.author?.full_name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                        <Clock className="h-3 w-3" /> {formatDateTime(c.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-wrap">{c.content}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              className="input-field flex-1"
            />
            <button type="submit" className="btn-primary px-3.5">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title="Delete Task"
        description={`Are you sure you want to delete "${task.title}"? This will also remove all comments.`}
        confirmLabel="Delete Task"
      />
    </>
  );
}
