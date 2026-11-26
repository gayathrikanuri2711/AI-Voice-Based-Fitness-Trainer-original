import app from './src/app.js';
import { env, validateEnv } from './src/config/env.js';

validateEnv();

const server = app.listen(env.port, () => {
  console.log(`[Node Backend] Listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

function shutdown(signal) {
  console.log(`[Node Backend] Received ${signal}. Closing server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
