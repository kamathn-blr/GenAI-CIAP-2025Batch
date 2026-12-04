import { db } from '../config/db.js';

export const getNotifications = (req, res) => {
  const notifications = db.table('notifications').find((n) => n.user_id === req.user.id);
  notifications.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  res.status(200).json({
    success: true,
    notifications,
    unreadCount,
  });
};

export const markAsRead = (req, res) => {
  const { id } = req.params;
  const notif = db.table('notifications').findById(id);

  if (!notif || notif.user_id !== req.user.id) {
    return res.status(404).json({ success: false, error: 'Notification not found.' });
  }

  const updated = db.table('notifications').update(id, { is_read: true });
  res.status(200).json({ success: true, notification: updated });
};

export const markAllAsRead = (req, res) => {
  db.table('notifications').updateWhere((n) => n.user_id === req.user.id, { is_read: true });
  res.status(200).json({ success: true, message: 'All notifications marked as read.' });
};

export default {
  getNotifications,
  markAsRead,
  markAllAsRead,
};
