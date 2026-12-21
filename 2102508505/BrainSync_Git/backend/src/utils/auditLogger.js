import { db } from '../config/db.js';

export const logAuditAction = ({ adminId, action, targetType, targetId = null, details = {}, ip = '127.0.0.1' }) => {
  try {
    return db.table('audit_logs').insert({
      admin_id: adminId,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
      ip_address: ip,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
    return null;
  }
};

export default {
  logAuditAction,
};
