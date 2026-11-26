import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function signAuthToken(payload) {
  return jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
}

export function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication token is required.', 401));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new AppError('Authentication token is empty.', 401));
  }

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    req.user = {
      id: decoded.userId,
      email: decoded.email
    };
    return next();
  } catch {
    return next(new AppError('Invalid or expired authentication token.', 401));
  }
}
