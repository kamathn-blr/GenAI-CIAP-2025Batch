import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/common/EmptyState';
import { formatDateTime } from '../utils/format';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const navigate = useNavigate();

  const load = async () => {
    try {
      const { data } = await api.get('/notifications?limit=100');
      setNotifications(data || []);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast('All notifications marked as read', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleOpen = async (n) => {
    if (!n.is_read) {
      await api.patch(`/notifications/${n.id}/read`);
      setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item)));
    }
    if (n.link) navigate(n.link);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Task assignments, comments, team invitations, and project updates
          </p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <button type="button" onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="h-4 w-4" /> Mark all as read
          </button>
        )}
      </div>

      {!loading && notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="You will receive updates here when tasks are assigned, completed, or commented on."
        />
      ) : (
        <div className="card-surface divide-y divide-[#E5E6F3] dark:divide-[#2D3158]">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => handleOpen(n)}
              className={`p-4 flex items-start justify-between gap-4 cursor-pointer hover:bg-[#F7F7FC] dark:hover:bg-[#25284A] transition-colors ${
                !n.is_read ? 'bg-[#F2F1FE]/50 dark:bg-[#25284A]/50' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#6257E8]" />}
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(n.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
