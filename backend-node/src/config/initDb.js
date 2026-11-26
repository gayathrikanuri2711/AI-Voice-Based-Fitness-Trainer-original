import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runSchema() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true
  });

  try {
    await connection.query(sql);
    console.log(`[DB Init] Successfully executed schema on database "${env.db.database}".`);
  } finally {
    await connection.end();
  }
}

runSchema().catch((err) => {
  console.error('[DB Init] Failed:', err.message);
  process.exit(1);
});
