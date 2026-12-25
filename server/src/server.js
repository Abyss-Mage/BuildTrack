import http from 'node:http';
import { once } from 'node:events';
import { env } from './config/env.js';

async function startServer() {
  try {
    let markReady;
    const ready = new Promise((resolve) => { markReady = resolve; });

    // Hostinger stops an app that has not called listen() within 3 seconds, and loading the modules plus
    // checking the database can take longer. So listen first; requests wait here until the app is ready.
    const server = http.createServer(async (req, res) => (await ready)(req, res));
    server.listen(env.PORT);
    await once(server, 'listening');
    console.log(`Server listening on port ${env.PORT} (${env.NODE_ENV}), starting up...`);

    const { default: db } = await import('./config/database.js');
    const { initializeDatabase } = await import('./database/init.js');
    const { app } = await import('./app.js');

    // Ensure database tables and initial seeds exist
    await initializeDatabase();
    markReady(app);

    console.log(`====================================================`);
    console.log(`Construction Expense Tracker API ready`);
    console.log(`Database engine: ${db.getClientType().toUpperCase()}`);
    console.log(`Uploads hosted at: /uploads/receipts`);
    console.log(`====================================================`);

    const gracefulShutdown = async (signal) => {
      console.log(`[Server] ${signal} signal received: closing HTTP server...`);
      server.close(async () => {
        console.log('[Server] HTTP server closed.');
        await db.close();
        console.log('[Server] Database pool closed. Exiting process.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    console.error('[Server Start Failure]', err);
    process.exit(1);
  }
}

startServer();
