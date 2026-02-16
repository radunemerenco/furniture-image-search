import { createApp } from './app.js';
import { connectToDatabase, disconnectFromDatabase } from './db.js';

const PORT = process.env.PORT || 3000;

async function start(): Promise<void> {
  // Connect to MongoDB before accepting requests
  await connectToDatabase();

  const app = createApp();

  const server = app.listen(PORT, () => {
    console.log(`[Server] Listening on http://localhost:${PORT}`);
  });

  // Graceful shutdown
  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    server.close();
    await disconnectFromDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
