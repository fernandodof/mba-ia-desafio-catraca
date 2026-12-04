import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pool } from '../src/db.js';
import { seedAccounts } from '../src/seed.js';
import { resolveDueTickets } from '../src/tickets/gateway.js';
import { findTicketById, getSeats } from '../src/tickets/model.js';
import {
  buyTicket,
  CARDS,
  createEvent,
  loggedInAs,
  postForm,
  publishEvent,
  resolveGateway,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();

type Managed = Awaited<ReturnType<typeof createEvent>>;

const cancel = ({ url, cookies }: Pick<Managed, 'url' | 'cookies'>) =>
  postForm(app(), `${url}/cancel`, {}, cookies);

const statusOf = async (ticketId: string) => (await findTicketById(ticketId))?.status;

test('cancelar estorna confirmados, cancela pendentes e mantém recusados (F06-C3, F06-C4, X11)', async () => {
  const event = await publishEvent(app());
  const confirmed = await buyTicket(app(), event.id);
  const declined = await buyTicket(app(), event.id, { card: CARDS.declines });
  await resolveGateway(confirmed.ticket.id, declined.ticket.id);
  const approvesLater = await buyTicket(app(), event.id, { card: CARDS.approvesSlowly });
  const declinesLater = await buyTicket(app(), event.id, { card: CARDS.declinesSlowly });

  const response = await cancel(event);

  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.location, event.url);
  assert.equal(await statusOf(confirmed.ticket.id), 'refunded');
  assert.equal(await statusOf(declined.ticket.id), 'declined');
  assert.equal(await statusOf(approvesLater.ticket.id), 'cancelled');
  assert.equal(await statusOf(declinesLater.ticket.id), 'cancelled');

  // A resposta do gateway chega depois: nada muda.
  await resolveGateway(approvesLater.ticket.id, declinesLater.ticket.id);
  assert.equal(await statusOf(approvesLater.ticket.id), 'cancelled');
  assert.equal(await statusOf(declinesLater.ticket.id), 'cancelled');

  for (const [{ buyer }, label] of [
    [confirmed, 'estornado'],
    [approvesLater, 'cancelado'],
  ] as const) {
    const { body } = await app().inject({ url: '/tickets', cookies: buyer.cookies });
    assert.match(body, new RegExp(`<td>${label}</td>`));
  }
});

const storedEvent = async (id: string) =>
  (await pool.query('SELECT * FROM events WHERE id = $1', [id])).rows[0];

test('rascunho e já cancelado dão 409 e nada muda (F06-C1, F06-C2)', async () => {
  const draft = await createEvent(app());
  const before = await storedEvent(draft.id);

  const refused = await cancel(draft);

  assert.equal(refused.statusCode, 409);
  assert.match(refused.body, /role="alert">Só um evento publicado pode ser cancelado/);
  assert.deepEqual(await storedEvent(draft.id), before);

  const event = await publishEvent(app());
  assert.equal((await cancel(event)).statusCode, 303);
  const cancelled = await storedEvent(event.id);
  assert.equal((await cancel(event)).statusCode, 409);
  assert.deepEqual(await storedEvent(event.id), cancelled);
});

test('cancelado sai da vitrine, não vende, não edita, não republica e não tem vagas (F06-C2, F06-C5, X07)', async () => {
  const event = await publishEvent(app());
  await buyTicket(app(), event.id);
  await cancel(event);
  const cancelled = await storedEvent(event.id);
  const { cookies } = await signupParticipant(app());

  assert.doesNotMatch((await app().inject('/')).body, new RegExp(event.event.name));
  const purchase = { cardNumber: CARDS.approves };
  const bought = await postForm(app(), `/events/${event.id}/purchase`, purchase, cookies);
  assert.equal(bought.statusCode, 404);
  const edited = await postForm(app(), event.url, event.event, event.cookies);
  assert.equal(edited.statusCode, 409);
  const published = await postForm(app(), `${event.url}/publish`, {}, event.cookies);
  assert.equal(published.statusCode, 409);
  assert.deepEqual(await storedEvent(event.id), cancelled);
  assert.equal((await getSeats(event.id)).availableSeats, 0);
});

test('só o dono cancela (F06-C7)', async () => {
  const event = await publishEvent(app());
  const { ticket } = await buyTicket(app(), event.id);
  const other = await loggedInAs(app(), seedAccounts[1]);
  const participant = await signupParticipant(app());

  for (const [cookies, status] of [
    [other, 404],
    [participant.cookies, 403],
    [{}, 303],
  ] as const) {
    const response = await cancel({ url: event.url, cookies });
    assert.equal(response.statusCode, status);
    assert.doesNotMatch(response.body, new RegExp(event.event.name));
    if (status === 303) assert.equal(response.headers.location, '/login');
  }
  assert.equal((await storedEvent(event.id)).cancelled_at, null);
  assert.equal(await statusOf(ticket.id), 'pending');
});

test('só o publicado mostra o botão de cancelar, com o aviso (F06-C1)', async () => {
  const event = await createEvent(app());
  const manage = async () => (await app().inject({ url: event.url, cookies: event.cookies })).body;
  assert.doesNotMatch(await manage(), /Cancelar evento/);

  await postForm(app(), `${event.url}/publish`, {}, event.cookies);
  const published = await manage();
  assert.match(published, new RegExp(`action="${event.url}/cancel"><button>Cancelar evento<`));
  assert.match(published, /irreversível/);

  await cancel(event);
  assert.doesNotMatch(await manage(), /Cancelar evento/);
});

const ticketStatuses = async (eventId: string) =>
  (
    await pool.query<{ status: string }>('SELECT status FROM tickets WHERE event_id = $1', [
      eventId,
    ])
  ).rows.map(({ status }) => status);

test('compras simultâneas ao cancelamento não deixam ingresso ativo (F06-C6)', async () => {
  const { cookies } = await signupParticipant(app());
  for (let round = 0; round < 5; round += 1) {
    const event = await publishEvent(app(), { capacity: '100' });
    const buy = () =>
      postForm(app(), `/events/${event.id}/purchase`, { cardNumber: CARDS.approves }, cookies);

    // Cancela com a primeira compra já respondida e as outras na fila; depois chegam mais.
    const before = Array.from({ length: 15 }, () => buy().then((response) => response));
    await Promise.race(before);
    const cancelling = cancel(event).then((response) => response);
    const responses = await Promise.all([...before, ...Array.from({ length: 15 }, buy)]);

    assert.equal((await cancelling).statusCode, 303);
    // Houve venda antes e recusa depois: o cancelamento caiu no meio.
    assert.deepEqual([...new Set(responses.map((r) => r.statusCode))].sort(), [303, 404]);
    const statuses = await ticketStatuses(event.id);
    assert.equal(statuses.length, responses.filter((r) => r.statusCode === 303).length);
    assert.deepEqual(
      statuses.filter((status) => status !== 'cancelled'),
      [],
    );
  }
});

test('gateway respondendo durante o cancelamento não deixa ingresso ativo (F06-C6)', async () => {
  const buyer = await signupParticipant(app());
  for (let round = 0; round < 20; round += 1) {
    const event = await publishEvent(app(), { capacity: '20' });
    for (let i = 0; i < 8; i += 1) await buyTicket(app(), event.id, { buyer });
    await pool.query('UPDATE tickets SET gateway_due_at = now() WHERE event_id = $1', [event.id]);
    // Conexões já abertas: abrir uma na hora atrasaria o gateway para depois do cancelamento.
    await Promise.all(Array.from({ length: 5 }, () => pool.query('SELECT 1')));

    // O atraso varia a cada rodada, para o gateway cair antes, no meio e depois.
    const resolving = new Promise((resolve) => setTimeout(resolve, round % 10)).then(
      resolveDueTickets,
    );
    const [response] = await Promise.all([cancel(event), resolving]);

    assert.equal(response.statusCode, 303);
    for (const status of await ticketStatuses(event.id)) {
      assert.ok(status === 'cancelled' || status === 'refunded', status);
    }
  }
});

test('evento e ingressos mudam na mesma transação (F06-C3)', async () => {
  const event = await publishEvent(app());
  const { ticket } = await buyTicket(app(), event.id);
  const holder = await pool.connect();
  try {
    // Confirmação sem commit: o cancelamento para na linha do ingresso.
    await holder.query('BEGIN');
    const { rows } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await holder.query(
      "UPDATE tickets SET status = 'confirmed' WHERE id = $1 AND status = 'pending'",
      [ticket.id],
    );
    const cancelling = cancel(event).then((response) => response);
    const isBlocked = async () =>
      (
        await pool.query('SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [
          rows[0]?.pid,
        ])
      ).rowCount;
    for (let tries = 0; !(await isBlocked()); tries += 1) {
      assert.ok(tries < 500, 'o cancelamento não parou na trava');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    assert.equal((await storedEvent(event.id)).cancelled_at, null);

    await holder.query('COMMIT');
    assert.equal((await cancelling).statusCode, 303);
    assert.equal(await statusOf(ticket.id), 'refunded');
  } finally {
    // Sem efeito depois do COMMIT; numa falha, solta a trava.
    await holder.query('ROLLBACK');
    holder.release();
  }
});

test('de dois cancelamentos simultâneos, só um vale (F06-C2)', async () => {
  for (let round = 0; round < 5; round += 1) {
    const event = await publishEvent(app());
    // Conexões já abertas, para os dois pedidos correrem juntos.
    await Promise.all(Array.from({ length: 5 }, () => pool.query('SELECT 1')));

    const responses = await Promise.all([cancel(event), cancel(event)]);

    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [303, 409]);
  }
});
