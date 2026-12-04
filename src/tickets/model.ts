import type pg from 'pg';
import { pool } from '../db.js';
import { EVENT_COLUMNS, type EventRecord, ON_SALE_SQL } from '../events/model.js';

type Db = pg.Pool | pg.PoolClient;

export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
export type Channel = 'storefront' | 'partner';

export const ticketStatusLabels: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

export type TicketRecord = {
  id: string;
  eventId: string;
  buyerId: string | null;
  buyerEmail: string;
  channel: Channel;
  code: string;
  status: TicketStatus;
  pricePaidCents: number;
  checkedInAt: Date | null;
  createdAt: Date;
};

/** Colunas de `tickets` com os nomes de `TicketRecord`. */
export const TICKET_COLUMNS = `id, event_id AS "eventId", buyer_id AS "buyerId",
  buyer_email AS "buyerEmail", channel, code, status, price_paid_cents AS "pricePaidCents",
  checked_in_at AS "checkedInAt", created_at AS "createdAt"`;

async function findTicket(column: 'id' | 'code', value: string, db: Db) {
  // O Postgres recusa o byte nulo.
  if (value.includes('\0')) return null;
  const { rows } = await db.query<TicketRecord>(
    `SELECT ${TICKET_COLUMNS} FROM tickets WHERE ${column} = $1`,
    [value],
  );
  return rows[0] ?? null;
}

export const findTicketById = (id: string, db: Db = pool) => findTicket('id', id, db);
export const findTicketByCode = (code: string, db: Db = pool) => findTicket('code', code, db);

/** Status que ocupam vaga (R05). */
export const OCCUPYING_SQL = `status IN ('pending', 'confirmed')`;

// Vagas (R05): a única definição. As expressões valem em consultas `FROM events`.
const OCCUPIED_SEATS_SQL = `(SELECT count(*)::int FROM tickets
  WHERE tickets.event_id = events.id AND tickets.${OCCUPYING_SQL})`;
export const AVAILABLE_SEATS_SQL = `CASE WHEN events.cancelled_at IS NOT NULL THEN 0
  ELSE greatest(events.capacity - ${OCCUPIED_SEATS_SQL}, 0) END`;

export type Seats = { occupiedSeats: number; availableSeats: number };

/**
 * Vagas de um evento que existe. Para decidir uma escrita, trave antes a linha do evento e chame
 * com o `client` da transação, em comando separado da trava (ADR 0002).
 */
export async function getSeats(eventId: string, db: Db = pool): Promise<Seats> {
  const { rows } = await db.query<Seats>(
    `SELECT ${OCCUPIED_SEATS_SQL} AS "occupiedSeats", ${AVAILABLE_SEATS_SQL} AS "availableSeats"
     FROM events WHERE id = $1`,
    [eventId],
  );
  if (!rows[0]) throw new Error(`Evento inexistente: ${eventId}`);
  return rows[0];
}

/** Os eventos à venda, na ordem da vitrine, com as vagas disponíveis. */
export async function listOnSaleEvents(db: Db = pool) {
  const { rows } = await db.query<EventRecord & { availableSeats: number }>(
    `SELECT ${EVENT_COLUMNS}, ${AVAILABLE_SEATS_SQL} AS "availableSeats"
     FROM events WHERE ${ON_SALE_SQL} ORDER BY starts_at, id`,
  );
  return rows;
}
