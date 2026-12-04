import { randomInt } from 'node:crypto';
import type pg from 'pg';
import { newId, transaction } from '../db.js';
import { ON_SALE_SQL } from '../events/model.js';
import { gatewayDecision } from './gateway.js';
import { type Channel, getSeats, TICKET_COLUMNS, type TicketRecord } from './model.js';

export type PurchaseInput = {
  eventId: string;
  /** `null` na compra de parceiro. */
  buyerId: string | null;
  buyerEmail: string;
  cardNumber: string;
  channel: Channel;
};

export type PurchaseError = 'invalid_card' | 'event_not_available' | 'sold_out';

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const newCode = () =>
  Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

/**
 * O único caminho de compra (R06, R07). Os erros são testados na ordem do tipo `PurchaseError`.
 * Quem chama garante que os campos são strings (um corpo JSON pode trazer outro tipo) e que
 * `buyerEmail` é válido e sem byte nulo (`isEmail`).
 */
export async function purchaseTicket(
  input: PurchaseInput,
): Promise<{ ticket: TicketRecord } | { error: PurchaseError }> {
  if (!/^\d{16}$/.test(input.cardNumber)) return { error: 'invalid_card' };
  // O Postgres recusa o byte nulo.
  if (input.eventId.includes('\0')) return { error: 'event_not_available' };

  return transaction(async (client) => {
    // A trava na linha do evento serializa as compras (ADR 0002).
    const { rows } = await client.query<{ priceCents: number }>(
      `SELECT price_cents AS "priceCents" FROM events
       WHERE id = $1 AND ${ON_SALE_SQL} FOR NO KEY UPDATE`,
      [input.eventId],
    );
    const event = rows[0];
    if (!event) return { error: 'event_not_available' as const };
    // Comando separado: só depois da trava ele enxerga a compra anterior.
    const { availableSeats } = await getSeats(input.eventId, client);
    if (availableSeats === 0) return { error: 'sold_out' as const };

    return { ticket: await insertTicket(client, input, event.priceCents) };
  });
}

async function insertTicket(
  client: pg.PoolClient,
  { eventId, buyerId, buyerEmail, cardNumber, channel }: PurchaseInput,
  priceCents: number,
): Promise<TicketRecord> {
  const { approves, delayMs } = gatewayDecision(cardNumber);
  // Código repetido não insere nada: sorteia outro.
  for (;;) {
    const { rows } = await client.query<TicketRecord>(
      `INSERT INTO tickets (id, event_id, buyer_id, buyer_email, channel, code, price_paid_cents,
         gateway_approves, gateway_due_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
         clock_timestamp() + make_interval(secs => $9))
       ON CONFLICT (code) DO NOTHING
       RETURNING ${TICKET_COLUMNS}`,
      [
        newId('tkt'),
        eventId,
        buyerId,
        buyerEmail,
        channel,
        newCode(),
        priceCents,
        approves,
        delayMs / 1000,
      ],
    );
    if (rows[0]) return rows[0];
  }
}
