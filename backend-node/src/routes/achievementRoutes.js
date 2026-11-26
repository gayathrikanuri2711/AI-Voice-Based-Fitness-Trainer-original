import { Router } from 'express';
import { getAchievements } from '../controllers/achievementController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', getAchievements);

export default router;
