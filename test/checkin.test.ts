import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { pool, transaction } from '../src/db.js';
import { seedAccounts } from '../src/seed.js';
import { findTicketById } from '../src/tickets/model.js';
import {
  buyTicket,
  CARDS,
  loggedInAs,
  newEvent,
  postForm,
  publishEvent,
  resolveGateway,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();

type Cookies = Record<string, string>;
type Owned = { url: string; cookies: Cookies };

const checkIn = ({ url, cookies }: Owned, code: string) =>
  postForm(app(), `${url}/checkin`, { code }, cookies);

const result = async (event: Owned, code: string) =>
  (await checkIn(event, code)).body.match(/<p role="status">(.*?)<\/p>/)?.[1];

async function confirmedTicket(eventId: string) {
  const { ticket } = await buyTicket(app(), eventId);
  await resolveGateway(ticket.id);
  return ticket;
}

async function publishForOtherOrganizer() {
  const cookies = await loggedInAs(app(), seedAccounts[1]);
  const url = String(
    (await postForm(app(), '/organizer/events', newEvent(), cookies)).headers.location,
  );
  await postForm(app(), `${url}/publish`, {}, cookies);
  return { id: url.split('/').at(-1) as string, url, cookies };
}

// Marca direta no banco: o cancelamento pela tela é da F06.
const cancelInDatabase = (eventId: string) =>
  pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [eventId]);

test('o código confirmado libera a entrada uma vez, sem mudar o status (F05-C1, F05-C2)', async () => {
  const event = await publishEvent(app());
  const { id } = await confirmedTicket(event.id);
  const { code } = (await findTicketById(id)) ?? assert.fail();

  assert.equal(await result(event, code), 'Entrada liberada');
  const entered = (await findTicketById(id)) ?? assert.fail();
  assert.ok(entered.checkedInAt);
  assert.equal(entered.status, 'confirmed');

  assert.equal(await result(event, code), 'Ingresso já utilizado');
  assert.deepEqual(await findTicketById(id), entered);
});

test('pendente e recusado não entram; código sem pontas e em minúsculas vale (X10)', async () => {
  const event = await publishEvent(app());
  const { ticket: pending } = await buyTicket(app(), event.id, { card: CARDS.declinesSlowly });
  const { ticket: declined } = await buyTicket(app(), event.id, { card: CARDS.declines });
  await resolveGateway(declined.id);
  const confirmed = await confirmedTicket(event.id);

  for (const { id, code } of [pending, declined]) {
    assert.equal(await result(event, code), 'Ingresso não confirmado');
    assert.equal((await findTicketById(id))?.checkedInAt, null);
  }
  assert.equal(await result(event, `  ${confirmed.code.toLowerCase()} `), 'Entrada liberada');
});

test('código inexistente ou de outro evento é inválido, também com evento cancelado', async () => {
  const event = await publishEvent(app());
  const sameOwner = await publishEvent(app());
  const foreign = await publishForOtherOrganizer();
  const others = [await confirmedTicket(sameOwner.id), await confirmedTicket(foreign.id)];
  const codes = ['ZZZZZZZZ', '', '\0', ...others.map(({ code }) => code)];

  const assertInvalid = async () => {
    for (const code of codes) {
      assert.equal(await result(event, code), 'Ingresso inválido para este evento', code);
    }
  };
  await assertInvalid();
  await cancelInDatabase(event.id);
  await assertInvalid();
  for (const { id } of others) assert.equal((await findTicketById(id))?.checkedInAt, null);
});

test('em evento cancelado a mensagem ocupa o lugar do campo e vence o status (X06)', async () => {
  const event = await publishEvent(app());
  const confirmed = await confirmedTicket(event.id);
  const { ticket: pending } = await buyTicket(app(), event.id, { card: CARDS.declinesSlowly });
  const used = await confirmedTicket(event.id);
  await checkIn(event, used.code);
  const page = async () => (await app().inject({ url: event.url, cookies: event.cookies })).body;
  const field = /name="code"/;
  assert.match(await page(), field);

  await cancelInDatabase(event.id);

  assert.match(await page(), /<p>Evento cancelado<\/p>/);
  assert.doesNotMatch(await page(), field);
  for (const { code } of [confirmed, pending, used]) {
    const { body } = await checkIn(event, code);
    assert.equal(body.match(/Evento cancelado<\/p>/g)?.length, 1);
    assert.doesNotMatch(body, field);
  }
  assert.equal((await findTicketById(confirmed.id))?.checkedInAt, null);
});

test('de 20 envios simultâneos do mesmo código, um só libera (F05-C3)', async () => {
  const event = await publishEvent(app());
  for (let round = 0; round < 3; round++) {
    const { code } = await confirmedTicket(event.id);

    const messages = await Promise.all(Array.from({ length: 20 }, () => result(event, code)));

    assert.equal(messages.filter((message) => message === 'Entrada liberada').length, 1);
    assert.equal(messages.filter((message) => message === 'Ingresso já utilizado').length, 19);
  }
});

// Espera o UPDATE do check-in parar no lock desta transação (os testes dividem o banco).
async function checkInBlockedBy(pid: number) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM pg_stat_activity
       WHERE wait_event_type = 'Lock' AND query LIKE '%UPDATE tickets SET checked_in_at%'
         AND $1 = ANY(pg_blocking_pids(pid))`,
      [pid],
    );
    if (rowCount) return;
    await setTimeout(10);
  }
  assert.fail('o check-in não chegou a esperar o lock');
}

test('o cancelamento que confirma no meio do check-in vence a entrada', async () => {
  const event = await publishEvent(app());
  const { id } = await confirmedTicket(event.id);
  const { code } = (await findTicketById(id)) ?? assert.fail();

  const { message } = await transaction(async (client) => {
    await client.query('SELECT 1 FROM events WHERE id = $1 FOR NO KEY UPDATE', [event.id]);
    await client.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [event.id]);
    await client.query("UPDATE tickets SET status = 'refunded' WHERE event_id = $1", [event.id]);
    // Dentro de um objeto, para o COMMIT não esperar o check-in que espera por ele.
    const message = result(event, code);
    const { rows } = await client.query('SELECT pg_backend_pid() AS pid');
    await checkInBlockedBy(rows[0].pid);
    return { message };
  });

  assert.equal(await message, 'Evento cancelado');
  assert.equal((await findTicketById(id))?.checkedInAt, null);
});

test('só o dono faz check-in (F05-C4, X06)', async () => {
  const event = await publishEvent(app());
  const ticket = await confirmedTicket(event.id);
  const other = await loggedInAs(app(), seedAccounts[1]);
  const participant = await signupParticipant(app());
  const cases: [Cookies, number][] = [
    [other, 404],
    [participant.cookies, 403],
    [{}, 303],
  ];

  for (const [cookies, status] of cases) {
    const response = await checkIn({ url: event.url, cookies }, ticket.code);

    assert.equal(response.statusCode, status);
    assert.doesNotMatch(response.body, new RegExp(event.event.name));
    if (status === 303) assert.equal(response.headers.location, '/login');
  }
  assert.equal((await findTicketById(ticket.id))?.checkedInAt, null);
});
