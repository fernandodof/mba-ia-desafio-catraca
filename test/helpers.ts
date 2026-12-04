import { after, before } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { seed } from '../src/seed.js';

/** Sobe o app sobre o Postgres dos gates e fecha tudo no fim do arquivo de teste. */
export function startApp(): () => FastifyInstance {
  let app: FastifyInstance;
  before(async () => {
    await migrate();
    await seed();
    app = await buildApp();
  });
  after(async () => {
    await app.close();
    await pool.end();
  });
  return () => app;
}
