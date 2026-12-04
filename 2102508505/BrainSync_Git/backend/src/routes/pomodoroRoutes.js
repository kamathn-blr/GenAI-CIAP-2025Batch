import { Router } from 'express';
import { getPomodoroState, updatePomodoroAction } from '../controllers/pomodoroController.js';
import { authenticateUser } from '../middlewares/auth.js';

const router = Router();

router.use(authenticateUser);

router.get('/groups/:id/pomodoro', getPomodoroState);
router.post('/groups/:id/pomodoro/action', updatePomodoroAction);

export default router;
