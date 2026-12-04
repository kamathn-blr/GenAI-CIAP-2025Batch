import { Router } from 'express';
import {
  getAdminStats,
  getAdminUsers,
  updateUserStatus,
  updateUserRole,
  getAdminReports,
  resolveReport,
  getAdminAuditLogs,
  adminDeleteGroup,
} from '../controllers/adminController.js';
import { authenticateUser } from '../middlewares/auth.js';
import { requirePlatformAdmin } from '../middlewares/adminAuth.js';

const router = Router();

router.use(authenticateUser);
router.use(requirePlatformAdmin);

router.get('/stats', getAdminStats);
router.get('/users', getAdminUsers);
router.patch('/users/:id/status', updateUserStatus);
router.patch('/users/:id/role', updateUserRole);

router.get('/reports', getAdminReports);
router.patch('/reports/:id', resolveReport);

router.get('/audit-logs', getAdminAuditLogs);
router.delete('/groups/:id', adminDeleteGroup);

export default router;
