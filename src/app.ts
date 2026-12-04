import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { authRoutes } from './auth/routes.js';
import { loadUser } from './auth/session.js';
import { pool } from './db.js';
import { homeRoutes } from './home.js';
import { organizerRoutes } from './organizer.js';

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  // `await`: o hook de leitura do cookie precisa vir antes de `loadUser`.
  await app.register(cookie);
  await app.register(formbody);
  app.decorateRequest('user', null);
  app.addHook('onRequest', loadUser);

  // `warn`: o healthcheck chama a cada 2 s e encheria o log.
  app.get('/health', { logLevel: 'warn' }, async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  // Uma linha por área/feature.
  app.register(authRoutes);
  app.register(homeRoutes);
  app.register(organizerRoutes);

  return app;
}
