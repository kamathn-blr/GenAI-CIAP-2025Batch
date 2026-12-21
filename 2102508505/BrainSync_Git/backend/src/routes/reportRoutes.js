import { Router } from 'express';
import { createReport, getMyReports } from '../controllers/reportController.js';
import { authenticateUser } from '../middlewares/auth.js';

const router = Router();

router.use(authenticateUser);

router.post('/', createReport);
router.get('/my', getMyReports);

export default router;
