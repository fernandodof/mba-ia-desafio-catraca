import type pg from 'pg';
import { pool } from '../db.js';
import type { Html } from '../html.js';

export type EventRecord = {
  id: string;
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
  publishedAt: Date | null;
  cancelledAt: Date | null;
};

/** Colunas de `events` com os nomes de `EventRecord`. */
export const EVENT_COLUMNS = `id, organizer_id AS "organizerId", name, starts_at AS "startsAt",
  venue, capacity, price_cents AS "priceCents", published_at AS "publishedAt",
  cancelled_at AS "cancelledAt"`;

// "Está à venda" (R02): a única definição, em SQL e em código. Mude as duas juntas.
export const ON_SALE_SQL = 'published_at IS NOT NULL AND cancelled_at IS NULL';
export const isOnSale = (event: EventRecord) =>
  event.publishedAt !== null && event.cancelledAt === null;

export type EventStatus = 'draft' | 'published' | 'cancelled';

export function eventStatus(event: EventRecord): EventStatus {
  if (event.cancelledAt) return 'cancelled';
  return isOnSale(event) ? 'published' : 'draft';
}

export const statusLabels: Record<EventStatus, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  cancelled: 'Cancelado',
};

/**
 * O evento, só se for deste organizador (R13); alheio e inexistente dão `null`.
 * Com `lock`, trava a linha até o fim da transação de `db` (ADR 0002).
 */
export async function findOwnedEvent(
  id: string,
  organizerId: string,
  { db = pool, lock = false }: { db?: pg.Pool | pg.PoolClient; lock?: boolean } = {},
): Promise<EventRecord | null> {
  // O Postgres recusa o byte nulo: sem isto, `%00` na URL daria 500.
  if (id.includes('\0')) return null;
  const { rows } = await db.query<EventRecord>(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 AND organizer_id = $2
     ${lock ? 'FOR NO KEY UPDATE' : ''}`,
    [id, organizerId],
  );
  return rows[0] ?? null;
}

/** O que a rota que responde com a página de gestão informa às seções. */
export type ManageContext = { checkinMessage?: string };

/** Espaço da página de gestão; `null` não mostra nada. */
export type ManageSection = (event: EventRecord, context: ManageContext) => Promise<Html | null>;
