import type { FastifyInstance } from 'fastify';
import { requireRole } from './auth/guards.js';
import { html, sendPage } from './html.js';

export async function organizerRoutes(app: FastifyInstance) {
  app.get('/organizer', { preHandler: requireRole('organizer') }, (_request, reply) =>
    sendPage(reply, 'Área do organizador', html`<p>Seus eventos aparecerão aqui.</p>`),
  );
}
