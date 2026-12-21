import { db } from '../config/db.js';
import { logAuditAction } from '../utils/auditLogger.js';

export const getAdminStats = (req, res) => {
  const totalUsers = db.table('users').count();
  const totalGroups = db.table('groups').count();
  const totalResources = db.table('resources').count();
  const totalDiscussions = db.table('discussions').count();
  const pendingReports = db.table('reports').count((r) => r.status === 'pending');

  const resources = db.table('resources').find();
  const totalDownloads = resources.reduce((acc, r) => acc + (r.download_count || 0), 0);
  const totalUpvotes = resources.reduce((acc, r) => acc + (r.upvotes_count || 0), 0);

  res.status(200).json({
    success: true,
    stats: {
      totalUsers,
      totalGroups,
      totalResources,
      totalDiscussions,
      totalDownloads,
      totalUpvotes,
      pendingReports,
    },
  });
};

export const getAdminUsers = (req, res) => {
  const { search, role, status } = req.query;
  let users = db.table('users').find();

  if (role && role !== 'All') {
    users = users.filter((u) => u.role === role);
  }

  if (status === 'banned') {
    users = users.filter((u) => u.is_banned);
  } else if (status === 'active') {
    users = users.filter((u) => !u.is_banned);
  }

  if (search) {
    const q = search.toLowerCase();
    users = users.filter((u) => u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.college?.toLowerCase().includes(q));
  }

  const sanitized = users.map((u) => {
    const { passwordHash, ...safeUser } = u;
    return safeUser;
  });

  res.status(200).json({ success: true, users: sanitized });
};

export const updateUserStatus = (req, res) => {
  const { id } = req.params;
  const { is_banned, reason } = req.body;

  const target = db.table('users').findById(id);
  if (!target) return res.status(404).json({ success: false, error: 'User not found.' });

  if (target.id === req.user.id) {
    return res.status(400).json({ success: false, error: 'Administrators cannot ban their own account.' });
  }

  const updated = db.table('users').update(id, { is_banned: Boolean(is_banned) });

  logAuditAction({
    adminId: req.user.id,
    action: is_banned ? 'USER_BANNED' : 'USER_UNBANNED',
    targetType: 'user',
    targetId: id,
    details: { userEmail: target.email, reason: reason || 'Administrative action' },
    ip: req.ip,
  });

  res.status(200).json({
    success: true,
    message: is_banned ? `User ${target.full_name} has been suspended.` : `User ${target.full_name} has been reactivated.`,
    user: updated,
  });
};

export const updateUserRole = (req, res) => {
  const { id } = req.params;
  const { role } = req.body; // 'student' or 'admin'

  if (!['student', 'admin'].includes(role)) {
    return res.status(400).json({ success: false, error: 'Invalid role specified.' });
  }

  const target = db.table('users').findById(id);
  if (!target) return res.status(404).json({ success: false, error: 'User not found.' });

  const updated = db.table('users').update(id, { role });

  logAuditAction({
    adminId: req.user.id,
    action: 'USER_ROLE_CHANGED',
    targetType: 'user',
    targetId: id,
    details: { previousRole: target.role, newRole: role },
    ip: req.ip,
  });

  res.status(200).json({ success: true, message: `Role updated to ${role}.`, user: updated });
};

export const getAdminReports = (req, res) => {
  const reports = db.table('reports').find();
  reports.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const enriched = reports.map((rep) => {
    const reporter = db.table('users').findById(rep.reporter_id);
    const reviewer = rep.reviewer_id ? db.table('users').findById(rep.reviewer_id) : null;
    return {
      ...rep,
      reporterName: reporter?.full_name || 'Student',
      reporterEmail: reporter?.email,
      reviewerName: reviewer?.full_name,
    };
  });

  res.status(200).json({ success: true, reports: enriched });
};

export const resolveReport = (req, res) => {
  const { id } = req.params;
  const { status, resolution_notes } = req.body; // 'resolved' or 'dismissed'

  const report = db.table('reports').findById(id);
  if (!report) return res.status(404).json({ success: false, error: 'Report not found.' });

  const updated = db.table('reports').update(id, {
    status: status || 'resolved',
    resolution_notes: resolution_notes || 'Moderator reviewed and closed report.',
    reviewer_id: req.user.id,
    resolved_at: new Date().toISOString(),
  });

  logAuditAction({
    adminId: req.user.id,
    action: 'REPORT_RESOLVED',
    targetType: 'report',
    targetId: id,
    details: { status, resolution_notes },
    ip: req.ip,
  });

  res.status(200).json({ success: true, message: 'Report resolved.', report: updated });
};

export const getAdminAuditLogs = (req, res) => {
  const logs = db.table('audit_logs').find();
  logs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const enriched = logs.map((log) => {
    const admin = db.table('users').findById(log.admin_id);
    return {
      ...log,
      adminName: admin?.full_name || 'Admin',
      adminEmail: admin?.email,
    };
  });

  res.status(200).json({ success: true, auditLogs: enriched });
};

export const adminDeleteGroup = (req, res) => {
  const { id } = req.params;
  const group = db.table('groups').findById(id);
  if (!group) return res.status(404).json({ success: false, error: 'Group not found.' });

  db.table('groups').delete(id);
  db.table('group_members').deleteWhere((m) => m.group_id === id);
  db.table('chat_messages').deleteWhere((m) => m.group_id === id);
  db.table('discussions').deleteWhere((d) => d.group_id === id);
  db.table('study_sessions').deleteWhere((s) => s.group_id === id);

  logAuditAction({
    adminId: req.user.id,
    action: 'GROUP_DELETED_BY_ADMIN',
    targetType: 'group',
    targetId: id,
    details: { groupName: group.name },
    ip: req.ip,
  });

  res.status(200).json({ success: true, message: `Group "${group.name}" deleted by administrator.` });
};

export default {
  getAdminStats,
  getAdminUsers,
  updateUserStatus,
  updateUserRole,
  getAdminReports,
  resolveReport,
  getAdminAuditLogs,
  adminDeleteGroup,
};
