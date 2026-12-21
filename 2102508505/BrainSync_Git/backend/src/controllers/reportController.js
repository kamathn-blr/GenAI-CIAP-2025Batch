import { db } from '../config/db.js';

export const createReport = (req, res) => {
  const { target_type, target_id, reason } = req.body;

  if (!target_type || !target_id || !reason) {
    return res.status(400).json({ success: false, error: 'Target type, target ID, and reason are required.' });
  }

  const newReport = db.table('reports').insert({
    reporter_id: req.user.id,
    target_type,
    target_id,
    reason,
    status: 'pending',
    reviewer_id: null,
    resolution_notes: null,
  });

  res.status(201).json({
    success: true,
    message: 'Report submitted successfully. Platform moderators will review it shortly.',
    report: newReport,
  });
};

export const getMyReports = (req, res) => {
  const reports = db.table('reports').find((r) => r.reporter_id === req.user.id);
  reports.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.status(200).json({ success: true, reports });
};

export default {
  createReport,
  getMyReports,
};
