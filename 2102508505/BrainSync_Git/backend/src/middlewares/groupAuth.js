import { db } from '../config/db.js';

export async function hasGroupMembership(userId, groupId) {
  if (!userId || !groupId) return false;
  const membership = await db.collection('group_members').findOne({ group_id: groupId, user_id: userId });
  return Boolean(membership);
}

export async function requireGroupMembership(req, res, next) {
  try {
    const groupId = req.params.groupId || req.params.id;
    if (!groupId) return res.status(400).json({ success: false, error: 'Group ID parameter is required.' });
    if (!req.user) return res.status(401).json({ success: false, error: 'Authentication required.' });

    const membership = await db.collection('group_members').findOne({ group_id: groupId, user_id: req.user.id });
    if (!membership) {
      return res.status(403).json({ success: false, error: 'You must be an active member of this study group to access this workspace.' });
    }

    req.membership = membership;
    req.isGroupAdmin = membership.role === 'admin';
    return next();
  } catch (err) {
    return next(err);
  }
}
