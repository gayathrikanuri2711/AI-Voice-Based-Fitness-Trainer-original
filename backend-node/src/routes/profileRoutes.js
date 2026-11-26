import { Router } from 'express';
import { z } from 'zod';
import {
  addWeightEntry,
  getProfile,
  getWeightHistory,
  updateProfile
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  age: z.number().int().min(10).max(120).nullable().optional(),
  heightCm: z.number().min(50).max(260).nullable().optional(),
  currentWeightKg: z.number().min(20).max(350),
  fitnessGoal: z.enum(['weight_loss', 'muscle_gain', 'endurance', 'general_fitness']),
  bio: z.string().max(1000).nullable().optional()
});

const addWeightSchema = z.object({
  weightKg: z.number().min(20).max(350),
  recordedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional()
});

router.use(requireAuth);
router.get('/', getProfile);
router.put('/', validateBody(updateProfileSchema), updateProfile);
router.get('/weight', getWeightHistory);
router.post('/weight', validateBody(addWeightSchema), addWeightEntry);

export default router;
