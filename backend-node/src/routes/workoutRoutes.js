import { Router } from 'express';
import { z } from 'zod';
import {
  completeWorkout,
  getWorkoutHistory,
  startWorkout,
  stopWorkoutSession
} from '../controllers/workoutController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const startWorkoutSchema = z.object({
  exerciseName: z.enum(['pushups', 'squats', 'lunges', 'bicep_curls', 'plank']),
  workoutMode: z.enum(['trainer', 'user']),
  workoutSpeed: z.enum(['low', 'medium', 'high']).optional(),
  targetValue: z.number().int().min(1).max(1000).nullable().optional()
});

const stopSessionSchema = z.object({
  sessionId: z.string().uuid()
});

const completeWorkoutSchema = z.object({
  sessionId: z.string().uuid(),
  fallbackSummary: z
    .object({
      exerciseName: z.enum(['pushups', 'squats', 'lunges', 'bicep_curls', 'plank']).optional(),
      workoutMode: z.enum(['trainer', 'user']).optional(),
      workoutSpeed: z.enum(['low', 'medium', 'high']).nullable().optional(),
      targetValue: z.number().int().nullable().optional(),
      completedReps: z.number().int().min(0).optional(),
      durationSeconds: z.number().int().min(0).optional(),
      status: z.enum(['completed', 'stopped_early']).optional(),
      postureScore: z.number().min(0).max(100).optional()
    })
    .optional()
});

router.use(requireAuth);
router.post('/start', validateBody(startWorkoutSchema), startWorkout);
router.post('/stop', validateBody(stopSessionSchema), stopWorkoutSession);
router.post('/complete', validateBody(completeWorkoutSchema), completeWorkout);
router.get('/history', getWorkoutHistory);

export default router;
