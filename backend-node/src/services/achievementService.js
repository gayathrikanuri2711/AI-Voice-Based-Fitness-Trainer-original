export const ACHIEVEMENT_CATALOG = [
  {
    code: 'FIRST_WORKOUT',
    title: 'First Workout',
    description: 'Complete your very first AI-guided training session.',
    metric: 'totalWorkouts',
    target: 1
  },
  {
    code: 'REPS_100',
    title: '100 Repetitions',
    description: 'Reach 100 cumulative repetitions across workouts.',
    metric: 'totalReps',
    target: 100
  },
  {
    code: 'WORKOUTS_10',
    title: '10 Workouts Completed',
    description: 'Complete 10 total workout sessions.',
    metric: 'totalWorkouts',
    target: 10
  },
  {
    code: 'STREAK_7_DAYS',
    title: '7-Day Workout Streak',
    description: 'Train consistently across 7 consecutive days.',
    metric: 'currentStreakDays',
    target: 7
  },
  {
    code: 'FITNESS_MILESTONE',
    title: 'Fitness Milestone',
    description: 'Burn 1,000+ estimated kcal across your recorded sessions.',
    metric: 'totalCalories',
    target: 1000
  }
];

function computeLongestAndCurrentStreak(dateStringsDesc) {
  if (!dateStringsDesc.length) return { currentStreakDays: 0, bestStreakDays: 0 };

  const uniqueMs = [...new Set(dateStringsDesc)].map((d) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  });
  uniqueMs.sort((a, b) => b - a);

  const ONE_DAY = 86400000;
  let best = 1;
  let run = 1;
  for (let i = 1; i < uniqueMs.length; i += 1) {
    if (uniqueMs[i - 1] - uniqueMs[i] === ONE_DAY) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 1;
    }
  }

  // Current streak counts consecutive days ending today or yesterday (UTC)
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let current = 0;
  if (todayUtc - uniqueMs[0] <= ONE_DAY) {
    current = 1;
    for (let i = 1; i < uniqueMs.length; i += 1) {
      if (uniqueMs[i - 1] - uniqueMs[i] === ONE_DAY) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return { currentStreakDays: current, bestStreakDays: best };
}

export async function getUserProgressMetrics(dbConn, userId) {
  const [aggRows] = await dbConn.query(
    `SELECT COUNT(*) AS totalWorkouts,
            COALESCE(SUM(CASE WHEN exercise_name <> 'plank' THEN completed_reps ELSE 0 END), 0) AS totalReps,
            COALESCE(SUM(estimated_calories), 0) AS totalCalories
     FROM workouts
     WHERE user_id = ?`,
    [userId]
  );

  const [dateRows] = await dbConn.query(
    `SELECT DISTINCT DATE_FORMAT(completed_at, '%Y-%m-%d') AS workoutDate
     FROM workouts
     WHERE user_id = ?
     ORDER BY workoutDate DESC`,
    [userId]
  );

  const { currentStreakDays, bestStreakDays } = computeLongestAndCurrentStreak(
    dateRows.map((r) => r.workoutDate)
  );

  const agg = aggRows[0] || {};
  return {
    totalWorkouts: Number(agg.totalWorkouts || 0),
    totalReps: Number(agg.totalReps || 0),
    totalCalories: Number(agg.totalCalories || 0),
    currentStreakDays,
    bestStreakDays
  };
}

export async function evaluateAndUnlockAchievements(dbConn, userId) {
  const metrics = await getUserProgressMetrics(dbConn, userId);
  const [existingRows] = await dbConn.query(
    'SELECT achievement_code AS code FROM achievements WHERE user_id = ?',
    [userId]
  );
  const alreadyUnlocked = new Set(existingRows.map((r) => r.code));

  const newlyUnlocked = [];
  for (const item of ACHIEVEMENT_CATALOG) {
    if (alreadyUnlocked.has(item.code)) continue;

    const currentVal =
      item.metric === 'currentStreakDays'
        ? Math.max(metrics.currentStreakDays, metrics.bestStreakDays)
        : metrics[item.metric] || 0;

    if (currentVal >= item.target) {
      await dbConn.query(
        `INSERT IGNORE INTO achievements (user_id, achievement_code, title, description)
         VALUES (?, ?, ?, ?)`,
        [userId, item.code, item.title, item.description]
      );
      newlyUnlocked.push({
        code: item.code,
        title: item.title,
        description: item.description
      });
    }
  }

  return { metrics, newlyUnlocked };
}
