import { testDbConnection } from '../config/db.js';
import { checkAiHealth } from '../services/aiClient.js';

export async function getHealthStatus(_req, res) {
  let databaseStatus = 'unreachable';
  try {
    await testDbConnection();
    databaseStatus = 'ok';
  } catch {
    databaseStatus = 'unreachable';
  }

  let aiStatus = 'unreachable';
  try {
    const aiHealth = await checkAiHealth();
    aiStatus = aiHealth?.status || 'ok';
  } catch {
    aiStatus = 'unreachable';
  }

  res.json({
    success: true,
    service: 'backend-node',
    status: 'ok',
    databaseStatus,
    aiServiceStatus: aiStatus,
    timestamp: new Date().toISOString()
  });
}
