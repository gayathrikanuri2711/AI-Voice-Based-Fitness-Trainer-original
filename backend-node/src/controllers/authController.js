import bcrypt from 'bcrypt';
import { pool } from '../config/db.js';
import { signAuthToken } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';

const BCRYPT_ROUNDS = 10;

async function fetchUserProfileById(userId) {
  const [rows] = await pool.query(
    `SELECT u.id, u.email, u.created_at AS createdAt,
            p.full_name AS fullName, p.age, p.height_cm AS heightCm,
            p.current_weight_kg AS currentWeightKg, p.fitness_goal AS fitnessGoal, p.bio
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    age: row.age,
    heightCm: row.heightCm !== null ? Number(row.heightCm) : null,
    currentWeightKg: row.currentWeightKg !== null ? Number(row.currentWeightKg) : null,
    fitnessGoal: row.fitnessGoal,
    bio: row.bio || '',
    createdAt: row.createdAt
  };
}

export async function register(req, res, next) {
  const { fullName, email, password, age, heightCm, currentWeightKg, fitnessGoal, bio } =
    req.validatedBody;
  const normalizedEmail = email.trim().toLowerCase();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      normalizedEmail
    ]);
    if (existing.length > 0) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const [userResult] = await conn.query(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [normalizedEmail, passwordHash]
    );
    const userId = userResult.insertId;

    await conn.query(
      `INSERT INTO user_profiles
        (user_id, full_name, age, height_cm, current_weight_kg, fitness_goal, bio)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        fullName.trim(),
        age ?? null,
        heightCm ?? null,
        currentWeightKg,
        fitnessGoal || 'general_fitness',
        bio ? bio.trim() : null
      ]
    );

    const today = new Date().toISOString().slice(0, 10);
    await conn.query(
      'INSERT INTO weight_history (user_id, weight_kg, recorded_at) VALUES (?, ?, ?)',
      [userId, currentWeightKg, today]
    );

    await conn.commit();

    const user = await fetchUserProfileById(userId);
    const token = signAuthToken({ userId: user.id, email: user.email });

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function login(req, res, next) {
  const { email, password } = req.validatedBody;
  const normalizedEmail = email.trim().toLowerCase();

  try {
    const [rows] = await pool.query(
      'SELECT id, email, password_hash FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    if (!rows.length) {
      throw new AppError('Invalid email or password.', 401);
    }

    const account = rows[0];
    const passwordMatches = await bcrypt.compare(password, account.password_hash);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password.', 401);
    }

    const user = await fetchUserProfileById(account.id);
    const token = signAuthToken({ userId: user.id, email: user.email });

    res.json({
      success: true,
      message: 'Signed in successfully.',
      token,
      user
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await fetchUserProfileById(req.user.id);
    if (!user) {
      throw new AppError('User account not found.', 404);
    }
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
}
