import type { FastifyReply, FastifyRequest } from 'fastify';
import { html, sendPage } from '../html.js';
import type { Role } from './session.js';

/**
 * `preHandler` de área protegida: sem sessão redireciona para `/login`, papel errado recebe 403.
 * Depois dele, `request.user` existe. Uso: `app.get(url, { preHandler: requireRole(...) }, ...)`.
 */
export function requireRole(role: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.redirect('/login', 303);
    if (request.user.role !== role) {
      return sendPage(
        reply.code(403),
        'Acesso negado',
        html`<p>Sua conta não acessa esta área.</p>`,
      );
    }
  };
}
