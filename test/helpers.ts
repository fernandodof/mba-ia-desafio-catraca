import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { seed, seedAccounts } from '../src/seed.js';
import { resolveDueTickets } from '../src/tickets/gateway.js';
import { TICKET_COLUMNS, type TicketRecord } from '../src/tickets/model.js';

/** Sobe o app sobre o Postgres dos gates e fecha tudo no fim do arquivo de teste. */
export function startApp(): () => FastifyInstance {
  let app: FastifyInstance;
  before(async () => {
    await migrate();
    await seed();
    app = await buildApp();
  });
  after(async () => {
    await app.close();
    await pool.end();
  });
  return () => app;
}

type Cookies = Record<string, string>;

export function postForm(
  app: FastifyInstance,
  url: string,
  fields: Record<string, string>,
  cookies: Cookies = {},
) {
  return app.inject({
    method: 'POST',
    url,
    cookies,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams(fields).toString(),
  });
}

/** Cookie de sessão que a resposta definiu, no formato aceito por `inject`. */
export function sessionCookie(response: { cookies: { name: string; value: string }[] }): Cookies {
  const sid = response.cookies.find((cookie) => cookie.name === 'sid')?.value;
  assert.ok(sid, 'a resposta não definiu o cookie de sessão');
  return { sid };
}

/** Dados de cadastro com e-mail inédito: os arquivos de teste dividem o mesmo banco. */
export function newAccount() {
  const suffix = randomUUID().slice(0, 8);
  return {
    name: `Pessoa ${suffix}`,
    email: `pessoa-${suffix}@exemplo.dev`,
    password: 'senha-de-teste',
  };
}

/** Entra com a conta e devolve o cookie. Para contas da seed, passe `seedAccounts[i]`. */
export async function loggedInAs(
  app: FastifyInstance,
  { email, password }: { email: string; password: string },
): Promise<Cookies> {
  return sessionCookie(await postForm(app, '/login', { email, password }));
}

/** Campos válidos de evento, com nome inédito. */
export function newEvent(overrides: Record<string, string> = {}) {
  return {
    name: `Evento ${randomUUID().slice(0, 8)}`,
    startsAt: '2099-03-15T20:30',
    venue: 'Sala Um',
    capacity: '10',
    price: '99,90',
    ...overrides,
  };
}

/** Cria um rascunho (organizador A) e devolve o id, a URL de gestão, os campos e o cookie do dono. */
export async function createEvent(app: FastifyInstance, overrides: Record<string, string> = {}) {
  const cookies = await loggedInAs(app, seedAccounts[0]);
  const event = newEvent(overrides);
  const created = await postForm(app, '/organizer/events', event, cookies);
  assert.equal(created.statusCode, 303);
  const url = String(created.headers.location);
  return { id: url.split('/').at(-1) as string, url, event, cookies };
}

/** O mesmo que `createEvent`, já publicado. */
export async function publishEvent(app: FastifyInstance, overrides: Record<string, string> = {}) {
  const created = await createEvent(app, overrides);
  const published = await postForm(app, `${created.url}/publish`, {}, created.cookies);
  assert.equal(published.statusCode, 303);
  return created;
}

/** Participante novo, criado pela tela, já com sessão. */
export async function signupParticipant(app: FastifyInstance) {
  const account = newAccount();
  const cookies = sessionCookie(await postForm(app, '/signup', account));
  return { ...account, cookies };
}

/** Cartões do gateway simulado, pelo resultado. */
export const CARDS = {
  approves: '4000000000000001',
  declines: '4000000000000002',
  approvesSlowly: '4000000000000003',
  declinesSlowly: '4000000000000004',
};

/** Compra pela vitrine com um participante (novo, se não vier) e devolve o ingresso criado. */
export async function buyTicket(
  app: FastifyInstance,
  eventId: string,
  {
    card = CARDS.approves,
    buyer,
  }: { card?: string; buyer?: { email: string; cookies: Cookies } } = {},
) {
  const participant = buyer ?? (await signupParticipant(app));
  const response = await postForm(
    app,
    `/events/${eventId}/purchase`,
    { cardNumber: card },
    participant.cookies,
  );
  assert.equal(response.statusCode, 303, response.body);
  const { rows } = await pool.query<TicketRecord>(
    `SELECT ${TICKET_COLUMNS} FROM tickets WHERE event_id = $1 AND buyer_email = $2
     ORDER BY created_at DESC LIMIT 1`,
    [eventId, participant.email],
  );
  return { ticket: rows[0] as TicketRecord, buyer: participant };
}

/**
 * Faz o gateway responder agora a estes ingressos. Nos gates o atraso é multiplicado
 * (`GATEWAY_DELAY_SCALE`), então nenhum outro vence sozinho no meio de um teste.
 */
export async function resolveGateway(...ticketIds: string[]) {
  await pool.query('UPDATE tickets SET gateway_due_at = now() WHERE id = ANY($1)', [ticketIds]);
  // `SKIP LOCKED`: outro arquivo de teste pode estar com a linha travada; repete até responder.
  do {
    await resolveDueTickets();
  } while (
    (
      await pool.query("SELECT 1 FROM tickets WHERE id = ANY($1) AND status = 'pending'", [
        ticketIds,
      ])
    ).rowCount
  );
}
