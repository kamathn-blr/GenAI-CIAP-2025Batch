import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import {
  Bell,
  CheckCircle2,
  Calendar,
  MessageSquare,
  ThumbsUp,
  UserPlus,
  Clock,
  CheckCheck,
  AlertCircle,
} from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { formatErrorMessage } from '../utils/errorHelper';
import toast from 'react-hot-toast';

export const NotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await api.get('/notifications');
      if (res.data && res.data.success && Array.isArray(res.data.notifications)) {
        setNotifications(res.data.notifications || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch (err) {
      // silent
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to mark notifications as read.'));
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'session_reminder':
        return <Calendar className="w-4 h-4 text-emerald-600" />;
      case 'discussion_reply':
        return <MessageSquare className="w-4 h-4 text-indigo-600" />;
      case 'resource_upvote':
        return <ThumbsUp className="w-4 h-4 text-amber-600" />;
      case 'member_joined':
        return <UserPlus className="w-4 h-4 text-violet-600" />;
      default:
        return <Bell className="w-4 h-4 text-slate-600" />;
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center">
        <LoadingSpinner text="Fetching notifications..." />
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-indigo-600" /> Notifications Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Activity updates from your study groups, session reminders, and resource upvotes.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" /> Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <Bell className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">You're all caught up!</h3>
          <p className="text-xs text-slate-500 mt-1">
            No unread alerts or notifications at this moment.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-xs">
          {notifications.map((n) => {
            const safeTitle =
              typeof n.title === 'object' && n.title !== null
                ? n.title.message || n.title.code || 'Notification'
                : n.title || 'Notification';

            const safeMessage =
              typeof n.message === 'object' && n.message !== null
                ? n.message.message || n.message.code || JSON.stringify(n.message)
                : String(n.message || '');

            return (
              <div
                key={n.id}
                onClick={() => !n.is_read && handleMarkAsRead(n.id)}
                className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors ${
                  n.is_read ? 'bg-white hover:bg-slate-50/70' : 'bg-indigo-50/30 hover:bg-indigo-50/50'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                    {getIcon(n.type)}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900">{safeTitle}</p>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{safeMessage}</p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(n.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </p>
                  </div>
                </div>

                {n.link && (
                  <Link
                    to={n.link}
                    className="px-3 py-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-white hover:bg-indigo-50 border border-slate-200 rounded-lg shrink-0 transition-colors"
                  >
                    View
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
