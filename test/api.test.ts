import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import { TICKET_COLUMNS, type TicketRecord } from '../src/tickets/model.js';
import {
  buyTicket,
  CARDS,
  createEvent,
  postForm,
  publishEvent,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();
const auth = { 'x-api-key': config.partnerApiKey };

const listEvents = async () =>
  (await app().inject({ url: '/api/partner/events', headers: auth })).json() as { id: string }[];

test('sem a chave certa, as três rotas dão 401, mesmo com corpo inválido (F04-C1)', async () => {
  const key = config.partnerApiKey;
  const routes = [
    { method: 'GET', url: '/api/partner/events' },
    { method: 'POST', url: '/api/partner/events/evt_nada/purchases', payload: '{quebrado' },
    { method: 'GET', url: '/api/partner/tickets/tkt_nada' },
  ] as const;
  for (const wrong of [undefined, '', 'errada', key.slice(0, -1), `${key}x`]) {
    for (const route of routes) {
      const response = await app().inject({
        ...route,
        headers: {
          'content-type': 'application/json',
          ...(wrong !== undefined && { 'x-api-key': wrong }),
        },
      });
      assert.equal(response.statusCode, 401, `${route.url} com ${wrong}`);
      assert.deepEqual(response.json(), { error: 'unauthorized' });
    }
  }
});

test('a listagem traz só os eventos à venda, com os campos do contrato (F04-C2, X05)', async () => {
  const draft = await createEvent(app());
  const { id, event } = await publishEvent(app(), { capacity: '3', price: '100' });

  const events = await listEvents();

  assert.deepEqual(
    events.find((listed) => listed.id === id),
    {
      id,
      name: event.name,
      startsAt: '2099-03-15T20:30:00-03:00',
      priceCents: 10000,
      availableSeats: 3,
    },
  );
  assert.ok(!events.some((listed) => listed.id === draft.id));
});

const valid = { buyerEmail: 'parceiro@exemplo.dev', cardNumber: CARDS.approves };

/** Compra pela API; `payload` em texto vai como está. */
const purchase = (
  eventId: string,
  payload: string | object = valid,
  contentType = 'application/json',
) =>
  app().inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: { ...auth, 'content-type': contentType },
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });

const storedTickets = async (eventId: string) =>
  (
    await pool.query<TicketRecord>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE event_id = $1`, [
      eventId,
    ])
  ).rows;

test('a compra responde 202 pendente e não se liga a conta (F04-C3)', async () => {
  const { id } = await publishEvent(app());

  const response = await purchase(id);

  assert.equal(response.statusCode, 202, response.body);
  const [ticket] = await storedTickets(id);
  assert.deepEqual(response.json(), {
    ticketId: ticket?.id,
    code: ticket?.code,
    status: 'pending',
  });
  assert.equal(ticket?.buyerId, null);
  assert.equal(ticket?.channel, 'partner');
  assert.equal(ticket?.buyerEmail, valid.buyerEmail);
});

const invalidBodies: [name: string, payload: string | object, contentType?: string][] = [
  ['vazio', ''],
  ['JSON quebrado', '{"buyerEmail":'],
  ['text/plain', JSON.stringify(valid), 'text/plain'],
  ['formulário', new URLSearchParams(valid).toString(), 'application/x-www-form-urlencoded'],
  ['tipo desconhecido', '<a/>', 'application/xml'],
  ['grande demais', { ...valid, extra: 'x'.repeat(2_000_000) }],
  ['__proto__', '{"__proto__":{}}'],
  ['null', 'null'],
  ['texto', '"abc"'],
  ['array', [valid]],
  ['sem e-mail', { cardNumber: valid.cardNumber }],
  ['sem cartão', { buyerEmail: valid.buyerEmail }],
  ['e-mail numérico', { ...valid, buyerEmail: 1 }],
  ['cartão numérico', { ...valid, cardNumber: 4000000000000001 }],
  ['cartão em lista', { ...valid, cardNumber: [valid.cardNumber] }],
  ['e-mail mal formado', { ...valid, buyerEmail: 'sem-arroba' }],
  ['byte nulo', { ...valid, buyerEmail: 'a\0@exemplo.dev' }],
  ['15 dígitos', { ...valid, cardNumber: '4'.repeat(15) }],
  ['17 dígitos', { ...valid, cardNumber: '4'.repeat(17) }],
  ['"123"', { ...valid, cardNumber: '123' }],
];

test('corpo inválido dá 422 e não cria nada, antes de olhar o evento (F04-C4)', async () => {
  const { id } = await publishEvent(app());

  for (const eventId of [id, 'evt_nada']) {
    for (const [name, payload, contentType] of invalidBodies) {
      const response = await purchase(eventId, payload, contentType);
      assert.equal(response.statusCode, 422, `${name} em ${eventId}: ${response.body}`);
      assert.deepEqual(response.json(), { error: 'invalid_request' });
    }
    const bodyless = await app().inject({
      method: 'POST',
      url: `/api/partner/events/${eventId}/purchases`,
      headers: auth,
    });
    assert.equal(bodyless.statusCode, 422);
  }
  assert.equal((await storedTickets(id)).length, 0);
});

test('evento fora de venda dá 404 e esgotado dá 409, sem criar nada (F04-C4, X05)', async () => {
  const draft = await createEvent(app());
  const cancelled = await publishEvent(app());
  await pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.id]);

  for (const eventId of ['evt_nada', draft.id, cancelled.id, '%00', 'x'.repeat(5000), '']) {
    const response = await purchase(eventId);
    assert.equal(response.statusCode, 404, `${eventId}: ${response.body}`);
    assert.deepEqual(response.json(), { error: 'event_not_available' });
  }
  assert.ok(!(await listEvents()).some((listed) => listed.id === cancelled.id));
  assert.equal((await storedTickets(draft.id)).length, 0);

  const full = await publishEvent(app(), { capacity: '1' });
  assert.equal((await purchase(full.id)).statusCode, 202);
  const refused = await purchase(full.id);
  assert.equal(refused.statusCode, 409);
  assert.deepEqual(refused.json(), { error: 'sold_out' });
  assert.equal((await storedTickets(full.id)).length, 1);
});

const findTicket = (ticketId: string) =>
  app().inject({ url: `/api/partner/tickets/${ticketId}`, headers: auth });

test('a consulta devolve ingresso dos dois canais; inexistente dá 404 (F04-C6, X09)', async () => {
  const { id } = await publishEvent(app());
  const { ticketId, code } = (await purchase(id)).json();
  const { ticket: fromStorefront } = await buyTicket(app(), id);

  for (const expected of [
    { ticketId, code },
    { ticketId: fromStorefront.id, code: fromStorefront.code },
  ]) {
    const response = await findTicket(expected.ticketId);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      ...expected,
      eventId: id,
      status: 'pending',
      checkedIn: false,
    });
  }
  await pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [ticketId]);
  assert.equal((await findTicket(ticketId)).json().checkedIn, true);

  for (const missing of ['tkt_nada', '%00', 'x'.repeat(5000), '']) {
    const response = await findTicket(missing);
    assert.equal(response.statusCode, 404, response.body);
    assert.deepEqual(response.json(), { error: 'ticket_not_found' });
  }
});

test('pela vitrine ou pela API, a vaga é a mesma (X09, R07)', async () => {
  const buyer = await signupParticipant(app());
  const first = await publishEvent(app(), { capacity: '1' });
  await buyTicket(app(), first.id, { buyer });
  assert.equal((await purchase(first.id)).statusCode, 409);

  const second = await publishEvent(app(), { capacity: '1' });
  assert.equal((await purchase(second.id)).statusCode, 202);
  const refused = await postForm(
    app(),
    `/events/${second.id}/purchase`,
    { cardNumber: CARDS.approves },
    buyer.cookies,
  );
  assert.equal(refused.statusCode, 409);
  assert.match(refused.body, /Ingressos esgotados/);
});

test('30 compras simultâneas para 5 vagas: 5×202 e 25×409, em eventos novos (F04-C5)', async () => {
  for (let round = 0; round < 3; round += 1) {
    const { id } = await publishEvent(app(), { capacity: '5' });

    const responses = await Promise.all(Array.from({ length: 30 }, () => purchase(id)));

    const statuses = responses.map((response) => response.statusCode).sort();
    assert.deepEqual(statuses, [...Array(5).fill(202), ...Array(25).fill(409)]);
    assert.equal((await storedTickets(id)).length, 5);
  }
});

test('URL mal codificada: sem a chave 401, com a chave o 404 da rota (F04-C1)', async () => {
  const urls = [
    ['GET', '/api/partner/tickets/%', 'ticket_not_found'],
    ['POST', '/api/partner/events/%FF/purchases', 'event_not_available'],
  ] as const;
  for (const [method, url, error] of urls) {
    for (const headers of [{}, { 'x-api-key': 'errada' }]) {
      const refused = await app().inject({ method, url, headers });
      assert.equal(refused.statusCode, 401, url);
      assert.deepEqual(refused.json(), { error: 'unauthorized' });
    }
    const missing = await app().inject({ method, url, headers: auth });
    assert.equal(missing.statusCode, 404, url);
    assert.deepEqual(missing.json(), { error });
  }
  const outside = await app().inject('/events/%');
  assert.equal(outside.statusCode, 400);
  assert.equal(outside.json().code, 'FST_ERR_BAD_URL');
});

test('erro de servidor na API continua 500, não vira 422', async (t) => {
  t.mock.method(pool, 'connect', async () => {
    throw new Error('detalhe interno');
  });
  const response = await purchase('evt_nada');
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal_error' });
});

test('a API não consulta a sessão do cookie', async (t) => {
  const query = t.mock.method(pool, 'query');
  const response = await app().inject({ url: '/api/partner/events', cookies: { sid: 'x' } });
  assert.equal(response.statusCode, 401);
  assert.equal(query.mock.callCount(), 0);
});
