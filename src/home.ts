import type { FastifyInstance } from 'fastify';
import { html, sendPage } from './html.js';

// Provisória: a F02 coloca a vitrine em `/`.
export async function homeRoutes(app: FastifyInstance) {
  app.get('/', (_request, reply) =>
    sendPage(reply, 'Catraca', html`<p>Venda de ingressos para eventos pequenos.</p>`),
  );
}
