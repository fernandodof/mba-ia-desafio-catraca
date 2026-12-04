import type { FastifyInstance, FastifyRequest } from 'fastify';
import { requireRole } from '../auth/guards.js';
import type { User } from '../auth/session.js';
import { pool } from '../db.js';
import { formField, html, sendPage } from '../html.js';
import { sendStorefront } from '../storefront.js';
import { type TicketStatus, ticketStatusLabels } from './model.js';
import { type PurchaseError, purchaseTicket } from './purchase.js';

// `requireRole` roda antes: há sempre um participante na sessão.
const participant = (request: FastifyRequest) => request.user as User;

const refusals: Record<PurchaseError, { status: number; message: string }> = {
  invalid_card: { status: 422, message: 'Informe os 16 dígitos do cartão, só números.' },
  event_not_available: { status: 404, message: 'Esse evento não está à venda.' },
  sold_out: { status: 409, message: 'Ingressos esgotados' },
};

export async function ticketRoutes(app: FastifyInstance) {
  const guard = { preHandler: requireRole('participant') };

  app.post<{ Params: { id: string } }>('/events/:id/purchase', guard, async (request, reply) => {
    const { id: buyerId, email: buyerEmail } = participant(request);
    const result = await purchaseTicket({
      eventId: request.params.id,
      buyerId,
      buyerEmail,
      cardNumber: formField(request.body, 'cardNumber'),
      channel: 'storefront',
    });
    if ('ticket' in result) return reply.redirect('/tickets', 303);
    const { status, message } = refusals[result.error];
    return sendStorefront(reply.code(status), message);
  });

  app.get('/tickets', guard, async (request, reply) => {
    const { rows } = await pool.query<{ eventName: string; status: TicketStatus; code: string }>(
      `SELECT e.name AS "eventName", t.status, t.code
       FROM tickets t JOIN events e ON e.id = t.event_id
       WHERE t.buyer_id = $1 ORDER BY t.created_at DESC, t.id`,
      [participant(request).id],
    );
    return sendPage(
      reply,
      'Meus ingressos',
      html`${rows.length === 0 && html`<p>Você ainda não tem ingressos.</p>`}
        ${
          rows.length > 0 &&
          html`<table>
            <thead><tr><th>Evento</th><th>Status</th><th>Código</th></tr></thead>
            <tbody>${rows.map(
              (ticket) =>
                html`<tr><td>${ticket.eventName}</td><td>${ticketStatusLabels[ticket.status]}</td><td><code>${ticket.code}</code></td></tr>`,
            )}</tbody>
          </table>`
        }`,
    );
  });
}
