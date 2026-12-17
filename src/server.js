import app from './app.js';
import { config } from './config.js';
import { connectPostgres, closePostgres } from './db/postgres.js';

async function start() {
  await connectPostgres();
  console.log('Connected to PostgreSQL');

  const server = app.listen(config.port, () => {
    console.log(`user-service listening on port ${config.port}`);
  });

  const shutdown = () => {
    server.close(async () => {
      await closePostgres();
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
