import { Router } from 'express';
import { explain, summarize, generateQuiz } from '../controllers/aiController.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

// Student AI Assistant endpoints (Requires student authentication)
router.use(requireAuth);

router.post('/explain', explain);
router.post('/summarize', summarize);
router.post('/quiz', generateQuiz);

export default router;
