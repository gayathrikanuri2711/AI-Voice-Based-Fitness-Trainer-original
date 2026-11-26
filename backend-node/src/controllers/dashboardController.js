import { pool } from '../config/db.js';

function buildDateRangeSeries(daysBack, rowsByDate) {
  const result = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let offset = daysBack - 1; offset >= 0; offset -= 1) {
    const d = new Date(today.getTime() - offset * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label = iso.slice(5); // MM-DD
    const row = rowsByDate.get(iso);
    result.push({
      date: iso,
      label,
      workouts: row ? Number(row.workouts) : 0,
      repetitions: row ? Number(row.repetitions) : 0,
      durationMinutes: row ? Number((Number(row.durationSeconds) / 60).toFixed(1)) : 0,
      estimatedCalories: row ? Number(Number(row.estimatedCalories).toFixed(1)) : 0
    });
  }
  return result;
}

export async function getDashboardSummary(req, res, next) {
  try {
    const userId = req.user.id;

    const [profileRows] = await pool.query(
      'SELECT current_weight_kg AS currentWeightKg FROM user_profiles WHERE user_id = ? LIMIT 1',
      [userId]
    );

    const [totalsRows] = await pool.query(
      `SELECT COUNT(*) AS totalWorkouts,
              COALESCE(SUM(CASE WHEN exercise_name <> 'plank' THEN completed_reps ELSE 0 END), 0) AS totalRepetitions,
              COALESCE(SUM(duration_seconds), 0) AS totalDurationSeconds,
              COALESCE(SUM(estimated_calories), 0) AS totalEstimatedCalories
       FROM workouts
       WHERE user_id = ?`,
      [userId]
    );

    const [dailyRows] = await pool.query(
      `SELECT COALESCE(SUM(duration_seconds), 0) AS dailyDurationSeconds,
              COALESCE(SUM(estimated_calories), 0) AS dailyEstimatedCalories
       FROM workouts
       WHERE user_id = ? AND DATE(completed_at) = CURDATE()`,
      [userId]
    );

    const [dailySeriesRows] = await pool.query(
      `SELECT DATE_FORMAT(completed_at, '%Y-%m-%d') AS day,
              COUNT(*) AS workouts,
              COALESCE(SUM(CASE WHEN exercise_name <> 'plank' THEN completed_reps ELSE 0 END), 0) AS repetitions,
              COALESCE(SUM(duration_seconds), 0) AS durationSeconds,
              COALESCE(SUM(estimated_calories), 0) AS estimatedCalories
       FROM workouts
       WHERE user_id = ? AND completed_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
       GROUP BY DATE_FORMAT(completed_at, '%Y-%m-%d')
       ORDER BY day ASC`,
      [userId]
    );

    const [weightRows] = await pool.query(
      `SELECT DATE_FORMAT(recorded_at, '%Y-%m-%d') AS recordedAt, weight_kg AS weightKg
       FROM weight_history
       WHERE user_id = ?
       ORDER BY recorded_at ASC, id ASC
       LIMIT 60`,
      [userId]
    );

    const [recentRows] = await pool.query(
      `SELECT w.id, w.exercise_name AS exerciseName, w.workout_mode AS workoutMode,
              w.completed_reps AS completedReps, w.duration_seconds AS durationSeconds,
              w.estimated_calories AS estimatedCalories, w.status, w.completed_at AS completedAt,
              d.posture_score AS postureScore
       FROM workouts w
       LEFT JOIN workout_details d ON d.workout_id = w.id
       WHERE w.user_id = ?
       ORDER BY w.completed_at DESC, w.id DESC
       LIMIT 5`,
      [userId]
    );

    const rowsByDate = new Map(dailySeriesRows.map((r) => [r.day, r]));
    const weeklyAnalytics = buildDateRangeSeries(7, rowsByDate);
    const monthlyAnalytics = buildDateRangeSeries(30, rowsByDate);

    const totals = totalsRows[0] || {};
    const daily = dailyRows[0] || {};

    res.json({
      success: true,
      summary: {
        currentWeightKg: profileRows.length ? Number(profileRows[0].currentWeightKg) : null,
        totalWorkouts: Number(totals.totalWorkouts || 0),
        totalRepetitions: Number(totals.totalRepetitions || 0),
        totalDurationSeconds: Number(totals.totalDurationSeconds || 0),
        totalEstimatedCalories: Number(Number(totals.totalEstimatedCalories || 0).toFixed(2)),
        dailyDurationSeconds: Number(daily.dailyDurationSeconds || 0),
        dailyEstimatedCalories: Number(Number(daily.dailyEstimatedCalories || 0).toFixed(2))
      },
      weeklyAnalytics,
      monthlyAnalytics,
      weightProgress: weightRows.map((w) => ({
        date: w.recordedAt,
        label: w.recordedAt.slice(5),
        weightKg: Number(w.weightKg)
      })),
      recentWorkouts: recentRows.map((r) => ({
        ...r,
        estimatedCalories: Number(r.estimatedCalories),
        postureScore: r.postureScore !== null ? Number(r.postureScore) : 100
      }))
    });
  } catch (err) {
    next(err);
  }
}
