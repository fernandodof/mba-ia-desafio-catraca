import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pool } from '../src/db.js';
import { seedAccounts } from '../src/seed.js';
import { gatewayDecision } from '../src/tickets/gateway.js';
import {
  findTicketByCode,
  findTicketById,
  getSeats,
  TICKET_COLUMNS,
  type TicketRecord,
} from '../src/tickets/model.js';
import { purchaseTicket } from '../src/tickets/purchase.js';
import {
  buyTicket,
  CARDS,
  createEvent,
  loggedInAs,
  newEvent,
  postForm,
  publishEvent,
  resolveGateway,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();

const purchase = (eventId: string, cookies = {}, cardNumber = CARDS.approves) =>
  postForm(app(), `/events/${eventId}/purchase`, { cardNumber }, cookies);

const storedTickets = async (eventId: string) =>
  (
    await pool.query<TicketRecord>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE event_id = $1`, [
      eventId,
    ])
  ).rows;

const myTickets = async (cookies: Record<string, string>) =>
  (await app().inject({ url: '/tickets', cookies })).body;

test('a compra responde 303 e o ingresso aparece pendente, com código (F03-C1, X02)', async () => {
  const { id, event } = await publishEvent(app());
  const buyer = await signupParticipant(app());

  const response = await postForm(
    app(),
    `/events/${id}/purchase`,
    { cardNumber: CARDS.approves },
    buyer.cookies,
  );

  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.location, '/tickets');
  const page = await myTickets(buyer.cookies);
  assert.match(page, new RegExp(`${event.name}</td><td>pendente</td><td><code>[A-Z0-9]{8}</code>`));
});

test('30 compras simultâneas para 5 vagas criam 5 ingressos, em eventos novos (F03-C6)', async () => {
  const buyers = await Promise.all([0, 1, 2].map(() => signupParticipant(app())));
  for (let round = 0; round < 3; round += 1) {
    const { id } = await publishEvent(app(), { capacity: '5' });

    const responses = await Promise.all(
      Array.from({ length: 30 }, (_, i) => purchase(id, buyers[i % 3]?.cookies)),
    );

    const statuses = responses.map((response) => response.statusCode).sort();
    assert.deepEqual(statuses, [...Array(5).fill(303), ...Array(25).fill(409)]);
    const tickets = await storedTickets(id);
    assert.equal(tickets.length, 5);
    assert.equal(new Set(tickets.map((ticket) => ticket.code)).size, 5);
  }
});

/** O bloco do evento na vitrine. */
async function storefrontCard(name: string, cookies = {}) {
  const { body } = await app().inject({ url: '/', cookies });
  return body.split('<article>').find((card) => card.includes(name)) ?? '';
}

test('pendente ocupa vaga, esgotado avisa nos dois lugares e a recusa libera (F03-C4, F03-C5)', async () => {
  const { id, event } = await publishEvent(app(), { capacity: '1' });
  const { cookies } = await signupParticipant(app());
  const organizer = await loggedInAs(app(), seedAccounts[0]);

  assert.match(await storefrontCard(event.name, cookies), /name="cardNumber"/);
  assert.match(await storefrontCard(event.name), /href="\/login"/);
  assert.doesNotMatch(await storefrontCard(event.name, organizer), /<form|href=/);
  const { ticket } = await buyTicket(app(), id, { card: CARDS.declinesSlowly });

  const soldOut = await purchase(id, cookies);
  assert.equal(soldOut.statusCode, 409);
  assert.match(soldOut.body, /role="alert">Ingressos esgotados/);
  const card = await storefrontCard(event.name, cookies);
  assert.match(card, /Ingressos esgotados/);
  assert.doesNotMatch(card, /<form/);
  assert.equal((await storedTickets(id)).length, 1);

  await resolveGateway(ticket.id);

  assert.equal((await findTicketById(ticket.id))?.status, 'declined');
  assert.equal((await purchase(id, cookies)).statusCode, 303);
});

test('cartão sem 16 dígitos dá 422 e não cria ingresso (F03-C2)', async () => {
  const { id } = await publishEvent(app());
  const { cookies } = await signupParticipant(app());

  for (const card of [
    '',
    '400000000000001',
    '40000000000000001',
    '400000000000000a',
    '4000 0000 0000 0001',
  ]) {
    const response = await purchase(id, cookies, card);
    assert.equal(response.statusCode, 422, card);
    assert.match(response.body, /role="alert"/);
  }
  assert.equal((await storedTickets(id)).length, 0);
});

test('só participante compra, e só evento à venda (F03-C1, X04)', async () => {
  const published = await publishEvent(app());
  const draft = await createEvent(app());
  const cancelled = await publishEvent(app());
  // Não há tela de cancelamento antes da F06.
  await pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.id]);
  const { cookies } = await signupParticipant(app());

  const visitor = await purchase(published.id);
  assert.equal(visitor.statusCode, 303);
  assert.equal(visitor.headers.location, '/login');
  assert.equal((await purchase(published.id, published.cookies)).statusCode, 403);
  for (const id of [draft.id, cancelled.id, 'evt_inexistente', 'evt_%00']) {
    assert.equal((await purchase(id, cookies)).statusCode, 404, id);
  }
  for (const { id } of [published, draft, cancelled]) {
    assert.equal((await storedTickets(id)).length, 0);
  }
  assert.equal((await getSeats(cancelled.id)).availableSeats, 0);
});

test('o gateway responde conforme o final do cartão, nas duas faixas (F03-C3)', () => {
  const table = [
    ['0001', true, 2_000, 5_000],
    ['0002', false, 2_000, 5_000],
    ['0003', true, 30_000, 40_000],
    ['0004', false, 30_000, 40_000],
    ['0000', false, 2_000, 5_000],
    ['9999', false, 2_000, 5_000],
  ] as const;
  for (const [ending, approves, min, max] of table) {
    for (let i = 0; i < 50; i += 1) {
      const decision = gatewayDecision(`400000000000${ending}`, 1);
      assert.equal(decision.approves, approves, ending);
      // Folga para o intervalo do laço, que é de 500 ms.
      assert.ok(decision.delayMs >= min && decision.delayMs <= max - 500, ending);
    }
  }
});

test('a resolução só muda pendente vencido; cancelado continua cancelado (R08, R11)', async () => {
  const { id } = await publishEvent(app());
  const { ticket: approved } = await buyTicket(app(), id);
  const { ticket: cancelled } = await buyTicket(app(), id);
  const { ticket: later } = await buyTicket(app(), id);
  await pool.query(`UPDATE tickets SET status = 'cancelled' WHERE id = $1`, [cancelled.id]);

  await resolveGateway(approved.id, cancelled.id);

  assert.equal((await findTicketById(approved.id))?.status, 'confirmed');
  assert.equal((await findTicketById(cancelled.id))?.status, 'cancelled');
  assert.equal((await findTicketById(later.id))?.status, 'pending');
});

test('cada um vê só os próprios ingressos, com status em português (F03-C7, X02)', async () => {
  const first = await publishEvent(app());
  const second = await publishEvent(app());
  const mine = await buyTicket(app(), first.id);
  const theirs = await buyTicket(app(), second.id, { card: CARDS.declines });
  await resolveGateway(mine.ticket.id, theirs.ticket.id);

  const page = await myTickets(mine.buyer.cookies);
  assert.match(
    page,
    new RegExp(`${first.event.name}</td><td>confirmado</td><td><code>${mine.ticket.code}<`),
  );
  assert.doesNotMatch(page, new RegExp(`${second.event.name}|${theirs.ticket.code}`));
  assert.match(await myTickets(theirs.buyer.cookies), /recusado/);

  assert.equal((await app().inject('/tickets')).statusCode, 303);
  assert.equal((await app().inject({ url: '/tickets', cookies: first.cookies })).statusCode, 403);
});

test('purchaseTicket vende para parceiro, sem conta, e o ingresso se acha por id e código', async () => {
  const { id } = await publishEvent(app());

  const result = await purchaseTicket({
    eventId: id,
    buyerId: null,
    buyerEmail: 'parceiro@exemplo.dev',
    cardNumber: CARDS.approves,
    channel: 'partner',
  });

  assert.ok('ticket' in result);
  assert.deepEqual(await findTicketById(result.ticket.id), result.ticket);
  assert.deepEqual(await findTicketByCode(result.ticket.code), result.ticket);
  assert.equal(await findTicketByCode('\0'), null);
});

test('o preço pago é o do momento da compra (R03, X04)', async () => {
  const { id, url, event, cookies } = await publishEvent(app(), { price: '100' });
  const before = await buyTicket(app(), id);
  assert.equal((await postForm(app(), url, { ...event, price: '150' }, cookies)).statusCode, 303);
  const after = await buyTicket(app(), id);

  assert.equal((await findTicketById(before.ticket.id))?.pricePaidCents, 10000);
  assert.equal(after.ticket.pricePaidCents, 15000);
});

test('lotação abaixo das vagas ocupadas é recusada (F03-C8, X04)', async () => {
  const { id, url, event, cookies } = await publishEvent(app(), { capacity: '3' });
  await buyTicket(app(), id);
  await buyTicket(app(), id);
  const edit = (capacity: string) =>
    postForm(app(), url, { ...event, capacity, venue: 'Sala Dois' }, cookies);

  const refused = await edit('1');
  assert.equal(refused.statusCode, 422);
  assert.match(refused.body, /role="alert"/);
  assert.match(refused.body, /<dd>3<\/dd>/);
  assert.doesNotMatch(refused.body, /<dd>Sala Dois/);

  assert.equal((await edit('2')).statusCode, 303);
  assert.equal((await edit('3')).statusCode, 303);
});

test('compras simultâneas à redução da lotação nunca passam dela (F03-C8)', async () => {
  const buyer = await signupParticipant(app());
  for (let round = 0; round < 5; round += 1) {
    const { id, url, cookies } = await publishEvent(app(), { capacity: '10' });

    const [edit] = await Promise.all([
      postForm(app(), url, newEvent({ capacity: '3' }), cookies),
      ...Array.from({ length: 10 }, () => purchase(id, buyer.cookies)),
    ]);

    const { capacity } = (await pool.query('SELECT capacity FROM events WHERE id = $1', [id]))
      .rows[0];
    assert.equal(capacity, edit.statusCode === 303 ? 3 : 10);
    assert.ok((await getSeats(id)).occupiedSeats <= capacity);
  }
});
