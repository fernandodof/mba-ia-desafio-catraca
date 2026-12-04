import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedAccounts } from '../src/seed.js';
import {
  buyTicket,
  CARDS,
  loggedInAs,
  postForm,
  publishEvent,
  resolveGateway,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();

type Owned = { url: string; cookies: Record<string, string> };

/** Os pares rótulo/valor do painel. */
async function dashboard({ url, cookies }: Owned) {
  const { body } = await app().inject({ url, cookies });
  const list = body.match(/<h2>Painel<\/h2>\s*<dl>([\s\S]*?)<\/dl>/)?.[1] ?? assert.fail(body);
  return Object.fromEntries(
    [...list.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(([, label, value]) => [label, value]),
  );
}

const numbers = (
  confirmed: number,
  pending: number,
  checkins: number,
  available: number,
  revenue: string,
  refunded: number,
) => ({
  Confirmados: String(confirmed),
  Pendentes: String(pending),
  'Check-ins': String(checkins),
  'Vagas disponíveis': String(available),
  Receita: revenue,
  Estornados: String(refunded),
});

const partner = { 'x-api-key': 'catraca-dev-partner-key' };

async function partnerBuy(eventId: string) {
  const response = await app().inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: partner,
    payload: { buyerEmail: 'parceiro@exemplo.dev', cardNumber: CARDS.approves },
  });
  return { status: response.statusCode, ...response.json() };
}

const partnerTicket = async (ticketId: string) =>
  (await app().inject({ url: `/api/partner/tickets/${ticketId}`, headers: partner })).json();

test('evento novo: seis números zerados e a lotação disponível (F07-C1, F07-C3)', async () => {
  const event = await publishEvent(app(), { capacity: '7' });

  assert.deepEqual(await dashboard(event), numbers(0, 0, 0, 7, 'R$ 0,00', 0));
});

test('pendente ocupa vaga; a confirmação entra na receita e a recusa libera (X12)', async () => {
  const event = await publishEvent(app(), { capacity: '5', price: '100' });
  const approved = await buyTicket(app(), event.id);
  const declined = await buyTicket(app(), event.id, { card: CARDS.declines });

  assert.deepEqual(await dashboard(event), numbers(0, 2, 0, 3, 'R$ 0,00', 0));

  await resolveGateway(approved.ticket.id, declined.ticket.id);
  assert.deepEqual(await dashboard(event), numbers(1, 0, 0, 4, 'R$ 100,00', 0));
});

test('a receita soma o preço de cada compra, e a lotação nova vale (F07-C2, X08)', async () => {
  const event = await publishEvent(app(), { capacity: '2', price: '1000' });
  const first = await buyTicket(app(), event.id);
  const edit = { ...event.event, capacity: '5', price: '234,56' };
  assert.equal((await postForm(app(), event.url, edit, event.cookies)).statusCode, 303);
  const second = await buyTicket(app(), event.id);
  await resolveGateway(first.ticket.id, second.ticket.id);

  assert.deepEqual(await dashboard(event), numbers(2, 0, 0, 3, 'R$ 1.234,56', 0));
});

test('compra pela API e check-in entram nos números e na consulta (X13, X14, X17)', async () => {
  const event = await publishEvent(app(), { capacity: '3', price: '50' });
  const { ticketId, code } = await partnerBuy(event.id);
  await resolveGateway(ticketId);
  assert.deepEqual(await dashboard(event), numbers(1, 0, 0, 2, 'R$ 50,00', 0));

  const entered = await postForm(app(), `${event.url}/checkin`, { code }, event.cookies);

  assert.match(entered.body, /Entrada liberada/);
  assert.deepEqual(await dashboard(event), numbers(1, 0, 1, 2, 'R$ 50,00', 0));
  assert.equal((await partnerTicket(ticketId)).checkedIn, true);
});

test('cancelado zera os números, conta estornados e fecha API e check-in (X15, X16, X18)', async () => {
  const event = await publishEvent(app(), { capacity: '5' });
  const entered = await partnerBuy(event.id);
  const confirmed = await buyTicket(app(), event.id);
  await resolveGateway(entered.ticketId, confirmed.ticket.id);
  await postForm(app(), `${event.url}/checkin`, { code: entered.code }, event.cookies);
  const pending = await partnerBuy(event.id);

  assert.equal((await postForm(app(), `${event.url}/cancel`, {}, event.cookies)).statusCode, 303);

  assert.deepEqual(await dashboard(event), numbers(0, 0, 0, 0, 'R$ 0,00', 2));
  const listed = (await app().inject({ url: '/api/partner/events', headers: partner })).json();
  assert.ok(!listed.some(({ id }: { id: string }) => id === event.id));
  assert.deepEqual(await partnerBuy(event.id), { status: 404, error: 'event_not_available' });
  assert.equal((await partnerTicket(entered.ticketId)).status, 'refunded');
  assert.equal((await partnerTicket(pending.ticketId)).status, 'cancelled');
  const page = await app().inject({ url: event.url, cookies: event.cookies });
  assert.match(page.body, /<p>Evento cancelado<\/p>/);
});

test('o painel só aparece para o dono (F07-C4)', async () => {
  const event = await publishEvent(app());
  const other = await loggedInAs(app(), seedAccounts[1]);
  const participant = await signupParticipant(app());

  for (const [cookies, status] of [
    [other, 404],
    [participant.cookies, 403],
    [{}, 303],
  ] as const) {
    const response = await app().inject({ url: event.url, cookies });
    assert.equal(response.statusCode, status);
    assert.doesNotMatch(response.body, /Painel|Receita/);
  }
});
