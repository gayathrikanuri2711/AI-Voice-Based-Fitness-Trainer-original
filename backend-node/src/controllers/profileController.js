import { pool } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';

export async function getProfile(req, res, next) {
  try {
    const [profileRows] = await pool.query(
      `SELECT u.id, u.email, p.full_name AS fullName, p.age,
              p.height_cm AS heightCm, p.current_weight_kg AS currentWeightKg,
              p.fitness_goal AS fitnessGoal, p.bio, p.updated_at AS updatedAt
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
      [req.user.id]
    );

    if (!profileRows.length) {
      throw new AppError('User profile not found.', 404);
    }

    const [weightRows] = await pool.query(
      `SELECT id, weight_kg AS weightKg, recorded_at AS recordedAt, created_at AS createdAt
       FROM weight_history
       WHERE user_id = ?
       ORDER BY recorded_at DESC, id DESC
       LIMIT 60`,
      [req.user.id]
    );

    const row = profileRows[0];
    res.json({
      success: true,
      profile: {
        ...row,
        heightCm: row.heightCm !== null ? Number(row.heightCm) : null,
        currentWeightKg: Number(row.currentWeightKg),
        bio: row.bio || ''
      },
      weightHistory: weightRows.map((w) => ({
        ...w,
        weightKg: Number(w.weightKg)
      }))
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  const { fullName, age, heightCm, currentWeightKg, fitnessGoal, bio } = req.validatedBody;
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      'SELECT current_weight_kg FROM user_profiles WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    if (!existingRows.length) {
      throw new AppError('User profile not found.', 404);
    }

    const previousWeight = Number(existingRows[0].current_weight_kg);

    await conn.query(
      `UPDATE user_profiles
       SET full_name = ?, age = ?, height_cm = ?, current_weight_kg = ?, fitness_goal = ?, bio = ?
       WHERE user_id = ?`,
      [
        fullName.trim(),
        age ?? null,
        heightCm ?? null,
        currentWeightKg,
        fitnessGoal,
        bio ? bio.trim() : null,
        req.user.id
      ]
    );

    if (Math.abs(previousWeight - Number(currentWeightKg)) >= 0.01) {
      const today = new Date().toISOString().slice(0, 10);
      await conn.query(
        'INSERT INTO weight_history (user_id, weight_kg, recorded_at) VALUES (?, ?, ?)',
        [req.user.id, currentWeightKg, today]
      );
    }

    await conn.commit();
    return getProfile(req, res, next);
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function getWeightHistory(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT id, weight_kg AS weightKg, recorded_at AS recordedAt, created_at AS createdAt
       FROM weight_history
       WHERE user_id = ?
       ORDER BY recorded_at ASC, id ASC`,
      [req.user.id]
    );

    res.json({
      success: true,
      weightHistory: rows.map((w) => ({
        ...w,
        weightKg: Number(w.weightKg)
      }))
    });
  } catch (err) {
    next(err);
  }
}

export async function addWeightEntry(req, res, next) {
  const { weightKg, recordedAt } = req.validatedBody;
  const dateStr = recordedAt || new Date().toISOString().slice(0, 10);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      'INSERT INTO weight_history (user_id, weight_kg, recorded_at) VALUES (?, ?, ?)',
      [req.user.id, weightKg, dateStr]
    );

    await conn.query(
      'UPDATE user_profiles SET current_weight_kg = ? WHERE user_id = ?',
      [weightKg, req.user.id]
    );

    await conn.commit();

    const [rows] = await conn.query(
      `SELECT id, weight_kg AS weightKg, recorded_at AS recordedAt, created_at AS createdAt
       FROM weight_history
       WHERE user_id = ?
       ORDER BY recorded_at DESC, id DESC
       LIMIT 60`,
      [req.user.id]
    );

    res.status(201).json({
      success: true,
      message: 'Weight entry saved.',
      currentWeightKg: Number(weightKg),
      weightHistory: rows.map((w) => ({
        ...w,
        weightKg: Number(w.weightKg)
      }))
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}
