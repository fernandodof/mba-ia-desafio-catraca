import Fastify, { type FastifyServerOptions } from 'fastify';
import { pool } from './db.js';

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  return app;
}
