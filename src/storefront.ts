import type { FastifyInstance } from 'fastify';
import { pool } from './db.js';
import { EVENT_COLUMNS, type EventRecord, ON_SALE_SQL } from './events/model.js';
import { formatDateTime, formatMoney } from './format.js';
import { html, sendPage } from './html.js';

export async function storefrontRoutes(app: FastifyInstance) {
  app.get('/', async (_request, reply) => {
    const { rows } = await pool.query<EventRecord>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE ${ON_SALE_SQL} ORDER BY starts_at, id`,
    );
    return sendPage(
      reply,
      'Eventos à venda',
      html`${rows.length === 0 && html`<p>Nenhum evento à venda no momento.</p>`}
        ${rows.map(
          (event) => html`<article>
            <h2>${event.name}</h2>
            <p>${formatDateTime(event.startsAt)} · ${event.venue}</p>
            <p>${formatMoney(event.priceCents)}</p>
          </article>`,
        )}`,
    );
  });
}
