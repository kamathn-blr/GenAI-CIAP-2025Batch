import { db } from '../config/db.js';

export const createNotification = ({ userId, actorId = null, type, title, message, link = null }) => {
  try {
    return db.table('notifications').insert({
      user_id: userId,
      actor_id: actorId,
      type,
      title,
      message,
      link,
      is_read: false,
    });
  } catch (err) {
    console.error('Failed to create notification:', err.message);
    return null;
  }
};

export default {
  createNotification,
};
