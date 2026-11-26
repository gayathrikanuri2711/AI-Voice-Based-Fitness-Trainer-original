import crypto from 'node:crypto';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { finalizeAiSession, initAiSession } from '../services/aiClient.js';
import { evaluateAndUnlockAchievements } from '../services/achievementService.js';
import { estimateCalories } from '../services/calorieService.js';

function createWsToken(sessionId, userId) {
  return crypto
    .createHmac('sha256', env.ai.internalSecret)
    .update(`${sessionId}:${userId}`)
    .digest('hex');
}

function toMysqlDatetime(value) {
  const date = value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return safeDate.toISOString().slice(0, 19).replace('T', ' ');
}

export async function startWorkout(req, res, next) {
  const { exerciseName, workoutMode, workoutSpeed, targetValue } = req.validatedBody;

  try {
    const [profileRows] = await pool.query(
      'SELECT current_weight_kg AS currentWeightKg FROM user_profiles WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    const weightKg = profileRows.length ? Number(profileRows[0].currentWeightKg) : 70;

    const sessionId = crypto.randomUUID();
    const aiInit = await initAiSession({
      session_id: sessionId,
      user_id: req.user.id,
      exercise_name: exerciseName,
      workout_mode: workoutMode,
      workout_speed: workoutMode === 'trainer' ? workoutSpeed || 'medium' : null,
      target_value: workoutMode === 'trainer' ? targetValue ?? 15 : null,
      user_weight_kg: weightKg
    });

    const wsToken = createWsToken(sessionId, req.user.id);

    res.status(201).json({
      success: true,
      sessionId,
      wsPath: aiInit.ws_path,
      wsToken,
      userWeightKg: weightKg
    });
  } catch (err) {
    next(err);
  }
}

export async function stopWorkoutSession(req, res, next) {
  const { sessionId } = req.validatedBody;
  try {
    const summary = await finalizeAiSession(sessionId);
    res.json({
      success: true,
      summary
    });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 404) {
      return res.json({ success: true, summary: null });
    }
    return next(err);
  }
}

export async function completeWorkout(req, res, next) {
  const { sessionId, fallbackSummary } = req.validatedBody;

  const conn = await pool.getConnection();
  try {
    // 1. Idempotency check: never insert duplicate records for the same sessionId
    const [existingRows] = await conn.query(
      `SELECT id, user_id AS userId, client_session_id AS clientSessionId,
              exercise_name AS exerciseName, workout_mode AS workoutMode,
              workout_speed AS workoutSpeed, target_value AS targetValue,
              completed_reps AS completedReps, duration_seconds AS durationSeconds,
              estimated_calories AS estimatedCalories, status,
              started_at AS startedAt, completed_at AS completedAt
       FROM workouts
       WHERE client_session_id = ? AND user_id = ?
       LIMIT 1`,
      [sessionId, req.user.id]
    );

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      return res.json({
        success: true,
        duplicatePrevented: true,
        caloriesIsEstimate: true,
        workout: {
          ...existing,
          estimatedCalories: Number(existing.estimatedCalories)
        }
      });
    }

    // 2. Finalize active AI session on Python backend
    let aiSummary = null;
    try {
      aiSummary = await finalizeAiSession(sessionId);
    } catch (err) {
      const canFallback =
        Boolean(fallbackSummary) &&
        err instanceof AppError &&
        (err.statusCode === 404 || err.statusCode === 503);
      if (!canFallback) {
        throw err;
      }
    }

    const source = aiSummary || fallbackSummary;
    if (!source) {
      throw new AppError('Workout session summary could not be found.', 404);
    }

    if (aiSummary && aiSummary.user_id !== req.user.id) {
      throw new AppError('You are not authorized to save this workout session.', 403);
    }

    const [profileRows] = await conn.query(
      'SELECT current_weight_kg AS currentWeightKg FROM user_profiles WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    const weightKg = profileRows.length ? Number(profileRows[0].currentWeightKg) : 70;

    const exerciseName = source.exercise_name || source.exerciseName;
    const workoutMode = source.workout_mode || source.workoutMode;
    const workoutSpeed =
      workoutMode === 'trainer' ? source.workout_speed || source.workoutSpeed || 'medium' : null;
    const targetValue =
      workoutMode === 'trainer' ? source.target_value ?? source.targetValue ?? null : null;
    const completedReps = Math.max(0, Number(source.completed_reps ?? source.completedReps ?? 0));
    const durationSeconds = Math.max(
      0,
      Number(source.duration_seconds ?? source.durationSeconds ?? 0)
    );
    const workoutStatus = source.status === 'completed' ? 'completed' : 'stopped_early';

    const calorieResult = estimateCalories({
      exerciseName,
      weightKg,
      durationSeconds,
      workoutSpeed: workoutSpeed || 'medium'
    });

    const postureScore = Number(source.posture_score ?? source.postureScore ?? 100);
    const postureWarningsCount = Math.max(
      0,
      Number(source.posture_warnings_count ?? source.postureWarningsCount ?? 0)
    );
    const feedbackSummary = source.feedback_summary ?? source.feedbackSummary ?? {};
    const avgRepDur = source.average_rep_duration_sec ?? source.averageRepDurationSec ?? null;
    const recognizedVoiceCounts =
      source.recognized_voice_counts ?? source.recognizedVoiceCounts ?? [];

    const startedAt = toMysqlDatetime(source.started_at || source.startedAt);
    const completedAt = toMysqlDatetime(source.completed_at || source.completedAt);

    // 3. Persist atomically into workouts + workout_details
    await conn.beginTransaction();

    const [insertRes] = await conn.query(
      `INSERT INTO workouts
        (user_id, client_session_id, exercise_name, workout_mode, workout_speed,
         target_value, completed_reps, duration_seconds, estimated_calories,
         status, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        sessionId,
        exerciseName,
        workoutMode,
        workoutSpeed,
        targetValue,
        completedReps,
        durationSeconds,
        calorieResult.estimatedCalories,
        workoutStatus,
        startedAt,
        completedAt
      ]
    );

    const workoutId = insertRes.insertId;

    await conn.query(
      `INSERT INTO workout_details
        (workout_id, posture_score, posture_warnings_count, feedback_summary,
         average_rep_duration_sec, recognized_voice_counts)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        workoutId,
        postureScore,
        postureWarningsCount,
        JSON.stringify(feedbackSummary),
        avgRepDur,
        JSON.stringify(recognizedVoiceCounts)
      ]
    );

    const { newlyUnlocked } = await evaluateAndUnlockAchievements(conn, req.user.id);

    await conn.commit();

    res.status(201).json({
      success: true,
      duplicatePrevented: false,
      caloriesIsEstimate: true,
      newlyUnlockedAchievements: newlyUnlocked,
      workout: {
        id: workoutId,
        clientSessionId: sessionId,
        exerciseName,
        workoutMode,
        workoutSpeed,
        targetValue,
        completedReps,
        durationSeconds,
        estimatedCalories: calorieResult.estimatedCalories,
        status: workoutStatus,
        postureScore,
        postureWarningsCount,
        startedAt,
        completedAt
      }
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore rollback if transaction was not started
    }
    next(err);
  } finally {
    conn.release();
  }
}

const VALID_EXERCISES = new Set(['pushups', 'squats', 'lunges', 'bicep_curls', 'plank']);

export async function getWorkoutHistory(req, res, next) {
  try {
    const { exercise, date, startDate, endDate } = req.query;
    const conditions = ['w.user_id = ?'];
    const params = [req.user.id];

    if (exercise && exercise !== 'all' && VALID_EXERCISES.has(String(exercise))) {
      conditions.push('w.exercise_name = ?');
      params.push(String(exercise));
    }

    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      conditions.push('DATE(w.completed_at) = ?');
      params.push(String(date));
    } else {
      if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(startDate))) {
        conditions.push('DATE(w.completed_at) >= ?');
        params.push(String(startDate));
      }
      if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate))) {
        conditions.push('DATE(w.completed_at) <= ?');
        params.push(String(endDate));
      }
    }

    const whereClause = conditions.join(' AND ');
    const [rows] = await pool.query(
      `SELECT w.id, w.client_session_id AS clientSessionId,
              w.exercise_name AS exerciseName, w.workout_mode AS workoutMode,
              w.workout_speed AS workoutSpeed, w.target_value AS targetValue,
              w.completed_reps AS completedReps, w.duration_seconds AS durationSeconds,
              w.estimated_calories AS estimatedCalories, w.status,
              w.started_at AS startedAt, w.completed_at AS completedAt,
              d.posture_score AS postureScore,
              d.posture_warnings_count AS postureWarningsCount
       FROM workouts w
       LEFT JOIN workout_details d ON d.workout_id = w.id
       WHERE ${whereClause}
       ORDER BY w.completed_at DESC, w.id DESC
       LIMIT 200`,
      params
    );

    res.json({
      success: true,
      workouts: rows.map((row) => ({
        ...row,
        estimatedCalories: Number(row.estimatedCalories),
        postureScore: row.postureScore !== null ? Number(row.postureScore) : 100
      }))
    });
  } catch (err) {
    next(err);
  }
}
