import type { FastifyInstance } from 'fastify';
import { requireRole } from '../../auth/guards.js';
import { transaction } from '../../db.js';
import { html } from '../../html.js';
import { OCCUPYING_SQL } from '../../tickets/model.js';
import { sendEventNotFound, sendManagePage } from '../manage.js';
import { findOwnedEvent, isOnSale, type ManageSection } from '../model.js';

// Espaço da F06 (cancelamento) na página de gestão.
export const cancelSection: ManageSection = async (event) =>
  isOnSale(event)
    ? html`<h2>Cancelamento</h2>
        <p>O cancelamento é irreversível: o evento para de vender, os ingressos confirmados são
          estornados e os pendentes, cancelados.</p>
        <form method="post" action="/organizer/events/${event.id}/cancel"><button>Cancelar evento</button></form>`
    : null;

// Rotas da F06; já registrado em `src/app.ts`.
export async function cancelRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>(
    '/organizer/events/:id/cancel',
    { preHandler: requireRole('organizer') },
    async (request, reply) => {
      const result = await transaction(async (client) => {
        // A mesma trava da compra e da edição (ADR 0002).
        const event = await findOwnedEvent(request.params.id, request.user?.id as string, {
          db: client,
          lock: true,
        });
        if (!event) return null;
        if (!isOnSale(event)) return { event, cancelled: false };
        await client.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [event.id]);
        // Um comando só: o gateway não pega a trava do evento e entraria entre dois (ADR 0003).
        await client.query(
          `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
           WHERE event_id = $1 AND ${OCCUPYING_SQL}`,
          [event.id],
        );
        return { event, cancelled: true };
      });

      // Responde só depois do COMMIT, já sem a trava.
      if (!result) return sendEventNotFound(reply);
      const { event, cancelled } = result;
      if (cancelled) return reply.redirect(`/organizer/events/${event.id}`, 303);
      const error = event.cancelledAt
        ? 'Evento já cancelado.'
        : 'Só um evento publicado pode ser cancelado.';
      return sendManagePage(reply.code(409), event, { error });
    },
  );
}
