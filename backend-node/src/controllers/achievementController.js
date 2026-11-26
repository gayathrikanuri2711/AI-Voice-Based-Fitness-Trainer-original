import { pool } from '../config/db.js';
import {
  ACHIEVEMENT_CATALOG,
  evaluateAndUnlockAchievements
} from '../services/achievementService.js';

export async function getAchievements(req, res, next) {
  try {
    const { metrics } = await evaluateAndUnlockAchievements(pool, req.user.id);

    const [rows] = await pool.query(
      `SELECT achievement_code AS code, title, description, unlocked_at AS unlockedAt
       FROM achievements
       WHERE user_id = ?
       ORDER BY unlocked_at DESC`,
      [req.user.id]
    );

    const unlockedMap = new Map(rows.map((r) => [r.code, r]));

    const achievements = ACHIEVEMENT_CATALOG.map((item) => {
      const unlockedRow = unlockedMap.get(item.code);
      const currentVal =
        item.metric === 'currentStreakDays'
          ? Math.max(metrics.currentStreakDays, metrics.bestStreakDays)
          : metrics[item.metric] || 0;
      const progressPct = Math.min(100, Math.round((currentVal / item.target) * 100));

      return {
        code: item.code,
        title: item.title,
        description: item.description,
        unlocked: Boolean(unlockedRow),
        unlockedAt: unlockedRow ? unlockedRow.unlockedAt : null,
        currentValue: Number(currentVal.toFixed ? currentVal.toFixed(1) : currentVal),
        targetValue: item.target,
        progressPct
      };
    });

    res.json({
      success: true,
      metrics,
      achievements
    });
  } catch (err) {
    next(err);
  }
}
