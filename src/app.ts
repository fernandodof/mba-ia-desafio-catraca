import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError, type FastifyServerOptions } from 'fastify';
import { frameworkErrors, partnerRoutes } from './api/routes.js';
import { authRoutes } from './auth/routes.js';
import { loadUser } from './auth/session.js';
import { pool } from './db.js';
import { eventRoutes } from './events/routes.js';
import { cancelRoutes } from './events/sections/cancel.js';
import { checkinRoutes } from './events/sections/checkin.js';
import { storefrontRoutes } from './storefront.js';
import { ticketRoutes } from './tickets/routes.js';

export async function buildApp(options: FastifyServerOptions = {}) {
  // Id longo chega à rota e vira o 404 dela (o padrão, 100, daria 414 antes da chave).
  // 16 KiB é o teto de cabeçalhos do Node: nenhum caminho passa disso.
  const app = Fastify({
    routerOptions: { maxParamLength: 16_384 },
    frameworkErrors,
    ...options,
  });

  // Antes dos `register`, para valer em todas as áreas. A mensagem de um 5xx não sai do servidor.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.send(error);
    request.log.error(error);
    return reply.code(status).send({ error: 'internal_error' });
  });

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
  app.register(storefrontRoutes);
  app.register(eventRoutes);
  app.register(checkinRoutes);
  app.register(cancelRoutes);
  app.register(ticketRoutes);
  app.register(partnerRoutes, { prefix: '/api/partner' });

  return app;
}
