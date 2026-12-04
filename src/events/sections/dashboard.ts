import { pool } from '../../db.js';
import { formatMoney } from '../../format.js';
import { html } from '../../html.js';
import { AVAILABLE_SEATS_SQL } from '../../tickets/model.js';
import type { ManageSection } from '../model.js';

type Numbers = {
  confirmed: number;
  pending: number;
  checkins: number;
  available: number;
  revenueCents: number;
  refunded: number;
};

// Um comando só: os seis números são do mesmo instante, mesmo com o gateway respondendo.
// `float8`: a soma passa do `int`, e `bigint` chegaria como texto.
const NUMBERS_SQL = `SELECT
    count(*) FILTER (WHERE t.status = 'confirmed')::int AS confirmed,
    count(*) FILTER (WHERE t.status = 'pending')::int AS pending,
    count(*) FILTER (WHERE t.status = 'confirmed' AND t.checked_in_at IS NOT NULL)::int AS checkins,
    ${AVAILABLE_SEATS_SQL} AS available,
    coalesce(sum(t.price_paid_cents) FILTER (WHERE t.status = 'confirmed'), 0)::float8
      AS "revenueCents",
    count(*) FILTER (WHERE t.status = 'refunded')::int AS refunded
  FROM events LEFT JOIN tickets t ON t.event_id = events.id
  WHERE events.id = $1 GROUP BY events.id`;

// Espaço da F07 (painel) na página de gestão.
export const dashboardSection: ManageSection = async (event) => {
  const { rows } = await pool.query<Numbers>(NUMBERS_SQL, [event.id]);
  const numbers = rows[0] as Numbers;
  return html`<h2>Painel</h2>
    <dl>
      <dt>Confirmados</dt><dd>${numbers.confirmed}</dd>
      <dt>Pendentes</dt><dd>${numbers.pending}</dd>
      <dt>Check-ins</dt><dd>${numbers.checkins}</dd>
      <dt>Vagas disponíveis</dt><dd>${numbers.available}</dd>
      <dt>Receita</dt><dd>${formatMoney(numbers.revenueCents)}</dd>
      <dt>Estornados</dt><dd>${numbers.refunded}</dd>
    </dl>`;
};
