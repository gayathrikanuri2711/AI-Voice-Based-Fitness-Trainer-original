import { Router } from 'express';
import { z } from 'zod';
import { getMe, login, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(100),
  age: z.number().int().min(10).max(120).nullable().optional(),
  heightCm: z.number().min(50).max(260).nullable().optional(),
  currentWeightKg: z.number().min(20).max(350),
  fitnessGoal: z
    .enum(['weight_loss', 'muscle_gain', 'endurance', 'general_fitness'])
    .optional(),
  bio: z.string().max(1000).nullable().optional()
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6)
});

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.post('/logout', requireAuth, (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});
router.get('/me', requireAuth, getMe);

export default router;
