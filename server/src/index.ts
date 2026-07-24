import type { Server } from 'http';
import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';

/**
 * Bind the port, retrying briefly on EADDRINUSE. On Windows `node --watch`
 * sometimes starts the new process before the previous one has released the
 * socket; without this a single collision crashes the process, which `--watch`
 * restarts, which collides again — an endless restart loop. Retrying a few
 * times rides over that hand-off window instead of crashing.
 */
function listenWithRetry(app: ReturnType<typeof createApp>, attempt = 1): Server {
  const MAX_ATTEMPTS = 10;
  const server = app.listen(env.port, () => {
    console.log(`[server] listening on port ${env.port} (${env.nodeEnv})`);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && attempt < MAX_ATTEMPTS) {
      console.warn(
        `[server] port ${env.port} busy, retry ${attempt}/${MAX_ATTEMPTS} in 400ms…`
      );
      setTimeout(() => listenWithRetry(app, attempt + 1), 400);
      return;
    }
    console.error('[server] listen failed', err);
    process.exit(1);
  });
  return server;
}

async function start() {
  await connectDb();
  const app = createApp();
  const server = listenWithRetry(app);

  // Release the port and DB connection promptly when `node --watch` (or Ctrl+C)
  // signals a restart, so the next process can bind without colliding.
  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    server.close(() => {
      mongoose.disconnect().finally(() => process.exit(0));
    });
    // Don't let a hung connection hold the port open indefinitely.
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('[server] failed to start', err);
  process.exit(1);
});
