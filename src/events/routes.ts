import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { requireRole } from '../auth/guards.js';
import { newId, pool, transaction } from '../db.js';
import { formatDateTime } from '../format.js';
import { html, sendPage } from '../html.js';
import { getSeats } from '../tickets/model.js';
import { type EventForm, emptyForm, parseEvent, readForm } from './input.js';
import { eventForm, sendEventNotFound, sendManagePage } from './manage.js';
import {
  EVENT_COLUMNS,
  type EventRecord,
  eventStatus,
  findOwnedEvent,
  statusLabels,
} from './model.js';

type EventRequest = FastifyRequest<{ Params: { id: string } }>;

// `requireRole` roda antes: há sempre um organizador na sessão.
const organizerId = (request: FastifyRequest) => request.user?.id as string;

function newEventPage(reply: FastifyReply, form: EventForm, error?: string) {
  return sendPage(
    reply,
    'Criar evento',
    html`${error && html`<p role="alert">${error}</p>`}
      ${eventForm('/organizer/events', form, 'Criar rascunho')}`,
  );
}

type Refusal = { status: 409 | 422; error: string; form?: EventForm };

/**
 * Escrita num evento do próprio organizador, com a linha travada (ADR 0002). `write` devolve a
 * recusa, se houver; evento cancelado é recusado antes dela.
 */
async function changeEvent(
  request: EventRequest,
  reply: FastifyReply,
  write: (client: pg.PoolClient, event: EventRecord) => Promise<Refusal | undefined>,
) {
  const result = await transaction(async (client) => {
    const event = await findOwnedEvent(request.params.id, organizerId(request), {
      db: client,
      lock: true,
    });
    if (!event) return null;
    const refusal: Refusal | undefined = event.cancelledAt
      ? { status: 409, error: 'Evento cancelado não pode ser alterado.' }
      : await write(client, event);
    return { event, refusal };
  });

  // Responde só depois do COMMIT, já sem a trava.
  if (!result) return sendEventNotFound(reply);
  const { event, refusal } = result;
  if (!refusal) return reply.redirect(`/organizer/events/${event.id}`, 303);
  const { status, ...page } = refusal;
  return sendManagePage(reply.code(status), event, page);
}

export async function eventRoutes(app: FastifyInstance) {
  const guard = { preHandler: requireRole('organizer') };

  app.get('/organizer', guard, async (request, reply) => {
    const { rows } = await pool.query<EventRecord>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE organizer_id = $1 ORDER BY starts_at, id`,
      [organizerId(request)],
    );
    return sendPage(
      reply,
      'Área do organizador',
      html`<p><a href="/organizer/events/new">Criar evento</a></p>
        ${rows.length === 0 && html`<p>Você ainda não tem eventos.</p>`}
        <ul>${rows.map(
          (event) => html`<li>
            <a href="/organizer/events/${event.id}">${event.name}</a> ·
            ${formatDateTime(event.startsAt)} · ${statusLabels[eventStatus(event)]}
          </li>`,
        )}</ul>`,
    );
  });

  app.get('/organizer/events/new', guard, (_request, reply) => newEventPage(reply, emptyForm));

  app.post('/organizer/events', guard, async (request, reply) => {
    const form = readForm(request.body);
    const parsed = parseEvent(form);
    if ('error' in parsed) return newEventPage(reply.code(422), form, parsed.error);

    const { name, startsAt, venue, capacity, priceCents } = parsed.value;
    const id = newId('evt');
    await pool.query(
      `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, organizerId(request), name, startsAt, venue, capacity, priceCents],
    );
    return reply.redirect(`/organizer/events/${id}`, 303);
  });

  app.get('/organizer/events/:id', guard, async (request: EventRequest, reply) => {
    const event = await findOwnedEvent(request.params.id, organizerId(request));
    return event ? sendManagePage(reply, event) : sendEventNotFound(reply);
  });

  app.post('/organizer/events/:id', guard, (request: EventRequest, reply) =>
    changeEvent(request, reply, async (client, event) => {
      const form = readForm(request.body);
      const parsed = parseEvent(form);
      if ('error' in parsed) return { status: 422, error: parsed.error, form };

      const { name, startsAt, venue, capacity, priceCents } = parsed.value;
      // Já sob a trava, em comando separado: nenhuma compra entra no meio (R03, ADR 0002).
      const { occupiedSeats } = await getSeats(event.id, client);
      if (capacity < occupiedSeats) {
        const error = `A lotação não pode ficar abaixo das ${occupiedSeats} vagas ocupadas.`;
        return { status: 422, error, form };
      }
      await client.query(
        `UPDATE events SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6
         WHERE id = $1`,
        [event.id, name, startsAt, venue, capacity, priceCents],
      );
    }),
  );

  // Depois de um POST que responde a página, a barra fica na URL da ação: o GET volta à gestão.
  for (const action of ['publish', 'checkin', 'cancel']) {
    app.get(`/organizer/events/:id/${action}`, guard, (request: EventRequest, reply) =>
      reply.redirect(`/organizer/events/${encodeURIComponent(request.params.id)}`, 303),
    );
  }

  app.post('/organizer/events/:id/publish', guard, (request: EventRequest, reply) =>
    changeEvent(request, reply, async (client, event) => {
      // Publicar de novo mantém a primeira data.
      await client.query(
        'UPDATE events SET published_at = COALESCE(published_at, now()) WHERE id = $1',
        [event.id],
      );
      return undefined;
    }),
  );
}
