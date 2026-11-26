import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'ai_fitness_trainer'
  },
  jwt: {
    secret: process.env.JWT_SECRET || '',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  ai: {
    serviceUrl: (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
    internalSecret: process.env.AI_INTERNAL_SECRET || ''
  }
};

export function validateEnv() {
  if (!env.jwt.secret) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }
  if (!env.ai.internalSecret) {
    throw new Error('Missing required environment variable: AI_INTERNAL_SECRET');
  }
}
