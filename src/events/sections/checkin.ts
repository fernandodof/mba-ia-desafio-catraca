import type { FastifyInstance, FastifyRequest } from 'fastify';
import { requireRole } from '../../auth/guards.js';
import { pool } from '../../db.js';
import { formField, html } from '../../html.js';
import { findTicketByCode, type TicketRecord } from '../../tickets/model.js';
import { sendEventNotFound, sendManagePage } from '../manage.js';
import { type EventRecord, findOwnedEvent, type ManageSection } from '../model.js';

export const checkinSection: ManageSection = async (event, { checkinMessage }) => {
  const form = event.cancelledAt
    ? !checkinMessage && html`<p>Evento cancelado</p>`
    : html`<form method="post" action="/organizer/events/${event.id}/checkin">
        <p><label>Código do ingresso <input name="code" autocomplete="off" required></label></p>
        <button>Fazer check-in</button>
      </form>`;
  return html`<h2>Check-in</h2>
    ${checkinMessage && html`<p role="status">${checkinMessage}</p>`}
    ${form}`;
};

/** A primeira situação que impede a entrada (R10); `null` se nada impede. */
function refusalOf(event: EventRecord, ticket: TicketRecord | null) {
  if (ticket?.eventId !== event.id) return 'Ingresso inválido para este evento';
  if (event.cancelledAt) return 'Evento cancelado';
  if (ticket.status !== 'confirmed') return 'Ingresso não confirmado';
  if (ticket.checkedInAt) return 'Ingresso já utilizado';
  return null;
}

export async function checkinRoutes(app: FastifyInstance) {
  app.post(
    '/organizer/events/:id/checkin',
    { preHandler: requireRole('organizer') },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const code = formField(request.body, 'code').trim().toUpperCase();
      // Repete só se a marca não pegar: o que mudou no meio não volta atrás, e vira recusa.
      for (;;) {
        // Ingresso antes do evento: um cancelamento já visto nele também aparece no evento.
        const ticket = await findTicketByCode(code);
        const event = await findOwnedEvent(request.params.id, request.user?.id as string);
        if (!event) return sendEventNotFound(reply);

        const refusal = refusalOf(event, ticket);
        if (!refusal) {
          // Condicional: de envios simultâneos, só um altera a linha.
          const { rowCount } = await pool.query(
            `UPDATE tickets SET checked_in_at = now()
             WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL`,
            [ticket?.id],
          );
          if (!rowCount) continue;
        }
        return sendManagePage(reply.code(refusal ? 422 : 200), event, {
          checkinMessage: refusal ?? 'Entrada liberada',
        });
      }
    },
  );
}
