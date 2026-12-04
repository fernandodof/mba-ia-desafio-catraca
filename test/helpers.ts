import { after, before } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { pool } from '../src/db.js';

/** Sobe o app sobre o Postgres dos gates e fecha tudo no fim do arquivo de teste. */
export function startApp(): () => FastifyInstance {
  let app: FastifyInstance;
  before(async () => {
    app = await buildApp();
  });
  after(async () => {
    await app.close();
    await pool.end();
  });
  return () => app;
}
