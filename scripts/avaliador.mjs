#!/usr/bin/env node
// Reproduz o fluxo público de docs/aceite.md contra um ambiente já no ar.
// Pode rodar várias vezes. Cada feature acrescenta os seus passos no seu bloco.
import assert from 'node:assert/strict';

const WEB = process.env.WEB ?? 'http://localhost:3000';
const API = process.env.API ?? 'http://localhost:3000';
// biome-ignore lint/correctness/noUnusedVariables: os passos da API de parceiro vão usar.
const KEY = process.env.KEY ?? 'catraca-dev-partner-key';

const organizers = ['a', 'b'].map((letter) => ({
  email: `organizador-${letter}@catraca.dev`,
  password: `catraca-organizador-${letter}`,
}));
const seedParticipant = { email: 'participante@catraca.dev', password: 'catraca-participante' };

/** Um navegador mínimo: guarda o cookie de sessão e não segue redirecionamentos. */
function browser() {
  let cookie = '';
  return async function request(path, form) {
    const response = await fetch(WEB + path, {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: cookie ? { cookie } : {},
      body: form && new URLSearchParams(form),
      signal: AbortSignal.timeout(10_000),
    });
    const session = response.headers.getSetCookie().find((value) => value.startsWith('sid='));
    if (session) cookie = session.split(';')[0];
    return {
      status: response.status,
      location: response.headers.get('location'),
      body: await response.text(),
    };
  };
}

async function login(account, home) {
  const page = browser();
  const response = await page('/login', account);
  assert.equal(response.status, 303, `entrada de ${account.email}`);
  assert.equal(response.location, home, `destino de ${account.email}`);
  return page;
}

async function step(name, check) {
  await check();
  console.log(`ok - ${name}`);
}

/** Participante novo, criado pela tela, já com sessão. */
async function newParticipant() {
  const page = browser();
  const email = `comprador-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@exemplo.dev`;
  const response = await page('/signup', { name: 'Comprador', email, password: 'senha-de-compra' });
  assert.equal(response.status, 303, `cadastro de ${email}`);
  return page;
}

/** O bloco do evento na vitrine, ou `undefined` se ele não está lá. */
const storefrontCard = async (page, name) =>
  (await page('/')).body.split('<article>').find((card) => card.includes(name));

const buy = (page, eventId, cardNumber) => page(`/events/${eventId}/purchase`, { cardNumber });

/** "Meus ingressos", do mais novo para o mais antigo. */
async function myTickets(page) {
  const { status, body } = await page('/tickets');
  assert.equal(status, 200, 'Meus ingressos');
  const row = /<tr><td>(.*?)<\/td><td>(.*?)<\/td><td><code>(.*?)<\/code><\/td><\/tr>/g;
  return [...body.matchAll(row)].map(([, event, label, code]) => ({ event, status: label, code }));
}

/** Compra pela vitrine e devolve o ingresso, como aparece logo depois. */
async function purchase(page, eventId, cardNumber) {
  const before = new Set((await myTickets(page)).map((ticket) => ticket.code));
  const started = Date.now();
  const response = await buy(page, eventId, cardNumber);
  assert.equal(response.status, 303, `compra em ${eventId}`);
  assert.equal(response.location, '/tickets');
  assert.ok(Date.now() - started < 1000, 'a compra esperou demais');
  const ticket = (await myTickets(page)).find(({ code }) => !before.has(code));
  assert.ok(ticket, 'o ingresso não apareceu em Meus ingressos');
  return ticket;
}

/** Espera o ingresso chegar ao status, em até `timeout` ms. */
async function waitStatus(page, code, status, timeout = 5000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const current = (await myTickets(page)).find((ticket) => ticket.code === code)?.status;
    if (current === status) return;
    assert.ok(Date.now() < deadline, `ingresso ${code}: ${current}, esperado ${status}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

console.log(`Avaliando ${WEB}`);

await step('produto e API acessíveis', async () => {
  const health = await fetch(`${API}/health`, { signal: AbortSignal.timeout(10_000) });
  assert.equal(health.status, 200);
  assert.equal((await browser()('/')).status, 200);
});

await step('contas da seed entram', async () => {
  for (const account of organizers) {
    const page = await login(account, '/organizer');
    assert.equal((await page('/organizer')).status, 200);
  }
  await login(seedParticipant, '/');
});

const participant = {
  name: 'Avaliador',
  email: `avaliador-${Date.now()}@exemplo.dev`,
  password: 'senha-do-avaliador',
};

await step('conta nova se cria, sai e entra', async () => {
  const page = browser();
  assert.equal((await page('/signup', participant)).status, 303);
  assert.match((await page('/')).body, /Avaliador/);
  assert.equal((await page('/logout', {})).status, 303);
  assert.doesNotMatch((await page('/')).body, /Avaliador/);
  await login(participant, '/');
});

await step('área do organizador barrada para visitante e participante', async () => {
  const visitor = await browser()('/organizer');
  assert.equal(visitor.status, 303);
  assert.equal(visitor.location, '/login');

  for (const account of [participant, seedParticipant]) {
    const page = await login(account, '/');
    assert.equal((await page('/organizer')).status, 403);
  }
});

/** Data e hora em `-03:00`, no formato do campo `datetime-local`, a `days` dias de agora. */
const dateInput = (days) =>
  new Date(Date.now() + days * 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 16);

const e1 = {
  name: `E1 ${Date.now()}`,
  startsAt: dateInput(30),
  venue: 'Auditório do avaliador',
  capacity: '2',
  price: '100',
};
let organizerA;
let e1Url;

await step('A cria E1, que fica fora da vitrine', async () => {
  organizerA = await login(organizers[0], '/organizer');
  const created = await organizerA('/organizer/events', e1);
  assert.equal(created.status, 303);
  e1Url = created.location;
  assert.match(e1Url, /^\/organizer\/events\/evt_\w+$/);
  assert.match((await organizerA(e1Url)).body, /Rascunho/);
  assert.doesNotMatch((await browser()('/')).body, new RegExp(e1.name));
});

await step('evento com data de ontem é rejeitado, ao criar e ao editar', async () => {
  const past = { ...e1, name: `Passado ${Date.now()}`, startsAt: dateInput(-1) };
  assert.equal((await organizerA('/organizer/events', past)).status, 422);
  assert.equal((await organizerA(e1Url, past)).status, 422);
  assert.doesNotMatch((await organizerA('/organizer')).body, new RegExp(past.name));
});

await step('E1 publicado aparece na vitrine', async () => {
  assert.equal((await organizerA(`${e1Url}/publish`, {})).status, 303);
  const { body } = await browser()('/');
  for (const text of [e1.name, e1.venue, 'R\\$ 100,00']) assert.match(body, new RegExp(text));
});

const e1Id = e1Url.split('/').at(-1);
const buyer = await login(participant, '/');
let t1;

await step('participante compra E1 com 0001: pendente, depois confirmado em até 5 s', async () => {
  t1 = await purchase(buyer, e1Id, '4000000000000001');
  assert.equal(t1.event, e1.name);
  assert.equal(t1.status, 'pendente');
  assert.match(t1.code, /^[A-Z0-9]{8}$/);
  await waitStatus(buyer, t1.code, 'confirmado');
});

// --- F04: passos 6 a 8, 15 e 16 (API de parceiros) ---
// Ao fim do passo 8, E1 precisa de 2 ingressos ocupando vaga: o passo de lotação conta com isso.

await step('E1 sem vaga mostra "Ingressos esgotados" e recusa a compra', async () => {
  const other = await newParticipant();
  const t3 = await purchase(other, e1Id, '4000000000000001');
  assert.equal((await myTickets(other)).length, 1);
  assert.notEqual(t3.code, t1.code);

  const card = await storefrontCard(buyer, e1.name);
  assert.match(card, /Ingressos esgotados/);
  assert.doesNotMatch(card, /<form/);
  const refused = await buy(buyer, e1Id, '4000000000000001');
  assert.equal(refused.status, 409);
  assert.match(refused.body, /Ingressos esgotados/);
  assert.equal((await myTickets(buyer)).length, 1);
  await waitStatus(other, t3.code, 'confirmado');
});

// --- fim F04 ---

await step(
  'lotação 1 é rejeitada; preço 150 e lotação 3 valem para a compra seguinte',
  async () => {
    assert.equal((await organizerA(e1Url, { ...e1, capacity: '1' })).status, 422);
    assert.equal((await organizerA(e1Url, { ...e1, capacity: '3', price: '150' })).status, 303);
    assert.match(await storefrontCard(buyer, e1.name), /R\$ 150,00/);
    const t4 = await purchase(buyer, e1Id, '4000000000000001');
    await waitStatus(buyer, t4.code, 'confirmado');
    assert.match(await storefrontCard(buyer, e1.name), /Ingressos esgotados/);
  },
);

// --- F05: passo 10 (check-in) ---
// O ingresso recusado (final 0002) é criado aqui, sem depender dos da F04.

// --- fim F05 ---

await step('B, participante e visitante não veem E1 pela lista nem pela URL', async () => {
  const secret = new RegExp(e1.name);
  const other = await login(organizers[1], '/organizer');
  assert.doesNotMatch((await other('/organizer')).body, secret);

  for (const [page, status] of [
    [other, 404],
    [await login(seedParticipant, '/'), 403],
    [browser(), 303],
  ]) {
    for (const response of [
      await page(e1Url),
      await page(e1Url, { ...e1, name: 'Invadido' }),
      await page(`${e1Url}/publish`, {}),
    ]) {
      assert.equal(response.status, status);
      assert.doesNotMatch(response.body, secret);
    }
  }
  assert.match((await organizerA(e1Url)).body, secret);
});

// --- F06: passos 12 a 14 (cancelamento) ---
// Compras pela vitrine; a parte da API (passo 13) e a do check-in (passo 14) são de outras features.

const e3 = { ...e1, name: `E3 ${Date.now()}`, capacity: '5', price: '50' };
const e3Buyer = await newParticipant();
let e3Url;
let e3Id;
let t5;
let t6;
let t5BoughtAt;

await step('cancelar E3 com um confirmado e um pendente', async () => {
  const created = await organizerA('/organizer/events', e3);
  assert.equal(created.status, 303);
  e3Url = created.location;
  e3Id = e3Url.split('/').at(-1);
  assert.doesNotMatch((await organizerA(e3Url)).body, /Cancelar evento/);
  assert.equal((await organizerA(`${e3Url}/cancel`, {})).status, 409);
  assert.equal((await organizerA(`${e3Url}/publish`, {})).status, 303);

  t5BoughtAt = Date.now();
  t5 = await purchase(e3Buyer, e3Id, '4000000000000003');
  t6 = await purchase(e3Buyer, e3Id, '4000000000000001');
  await waitStatus(e3Buyer, t6.code, 'confirmado');

  assert.match((await organizerA(e3Url)).body, /Cancelar evento/);
  const cancelled = await organizerA(`${e3Url}/cancel`, {});
  assert.ok(Date.now() - t5BoughtAt < 30_000, 'T5 já não estava pendente');
  assert.equal(cancelled.status, 303);
  assert.equal(cancelled.location, e3Url);
});

await step(
  'E3 cancelado: fora da vitrine, sem venda nem edição, T6 estornado e T5 cancelado',
  async () => {
    await Promise.all([
      waitStatus(e3Buyer, t6.code, 'estornado', 10_000),
      waitStatus(e3Buyer, t5.code, 'cancelado', 10_000),
    ]);
    assert.equal(await storefrontCard(e3Buyer, e3.name), undefined);
    assert.equal((await buy(e3Buyer, e3Id, '4000000000000001')).status, 404);
    assert.equal((await myTickets(e3Buyer)).length, 2);

    const manage = (await organizerA(e3Url)).body;
    assert.match(manage, /Cancelado/);
    assert.doesNotMatch(manage, /<h2>Editar|Cancelar evento/);
    for (const [path, form] of [
      [e3Url, e3],
      [`${e3Url}/publish`, {}],
      [`${e3Url}/cancel`, {}],
    ]) {
      assert.equal((await organizerA(path, form)).status, 409, path);
    }
  },
);

await step('45 s depois da compra, T5 continua cancelado', async () => {
  await new Promise((resolve) => setTimeout(resolve, t5BoughtAt + 45_000 - Date.now()));
  const status = Object.fromEntries((await myTickets(e3Buyer)).map((t) => [t.code, t.status]));
  assert.deepEqual(status, { [t5.code]: 'cancelado', [t6.code]: 'estornado' });
});

// --- fim F06 ---
