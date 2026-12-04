#!/usr/bin/env node
// Reproduz o fluxo público de docs/aceite.md contra um ambiente já no ar.
// Pode rodar várias vezes. Os passos seguem a ordem de docs/aceite.md.
import assert from 'node:assert/strict';

const WEB = process.env.WEB ?? 'http://localhost:3000';
const API = process.env.API ?? 'http://localhost:3000';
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
const storefrontCard = async (page, name) => {
  const { status, body } = await page('/');
  assert.equal(status, 200, 'vitrine');
  return body.split('<article>').find((card) => card.includes(name));
};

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

/** Chamada à API de parceiros; com `body`, é um `POST` em JSON. `key: null` omite o cabeçalho. */
async function partner(path, body, key = KEY) {
  const response = await fetch(`${API}/api/partner${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(key !== null && { 'x-api-key': key }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.json() };
}

const partnerBuy = (eventId, cardNumber) =>
  partner(`/events/${eventId}/purchases`, { buyerEmail: 'parceiro@exemplo.dev', cardNumber });

const listed = async (eventId) => (await partner('/events')).body.find(({ id }) => id === eventId);

/** Espera o ingresso chegar ao status pela API, em até `timeout` ms. */
async function waitPartner(ticketId, status, timeout = 5000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const current = (await partner(`/tickets/${ticketId}`)).body.status;
    if (current === status) return;
    assert.ok(Date.now() < deadline, `ingresso ${ticketId}: ${current}, esperado ${status}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** Cria e publica um evento; devolve a URL de gestão e o id. */
async function publishedEvent(page, fields) {
  const created = await page('/organizer/events', fields);
  assert.equal(created.status, 303, `criação de ${fields.name}`);
  assert.equal((await page(`${created.location}/publish`, {})).status, 303);
  return { url: created.location, id: created.location.split('/').at(-1) };
}

/** Faz check-in na página de gestão e confere a mensagem. */
async function checkIn(page, url, code, message) {
  const { body } = await page(`${url}/checkin`, { code });
  assert.match(body, new RegExp(`<p role="status">${message}</p>`), `código ${code}`);
}

const PANEL = [
  'Confirmados',
  'Pendentes',
  'Check-ins',
  'Vagas disponíveis',
  'Receita',
  'Estornados',
];

/** Os valores do painel, na ordem de `PANEL`; confere os rótulos. */
async function panel(page, url) {
  const { status, body } = await page(url);
  assert.equal(status, 200, 'página de gestão');
  const list = body.match(/<h2>Painel<\/h2>\s*<dl>([\s\S]*?)<\/dl>/)?.[1];
  assert.ok(list, 'a página de gestão não tem painel');
  const pairs = [...list.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)];
  assert.deepEqual(
    pairs.map(([, label]) => label),
    PANEL,
  );
  return pairs.map(([, , value]) => value);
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

/** Dias de hoje até o dia 15 do mês seguinte (o fluxo pede E1 "no mês seguinte"). */
const daysToNextMonth = () => {
  const now = new Date();
  return Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15) - now) / 86_400_000);
};

const e1 = {
  name: `E1 ${Date.now()}`,
  startsAt: dateInput(daysToNextMonth()),
  venue: 'Auditório do avaliador',
  capacity: '2',
  price: '100',
};
let organizerA;
let e1Url;

await step('A cria E1, que fica fora da vitrine e da API', async () => {
  organizerA = await login(organizers[0], '/organizer');
  const created = await organizerA('/organizer/events', e1);
  assert.equal(created.status, 303);
  e1Url = created.location;
  assert.match(e1Url, /^\/organizer\/events\/evt_\w+$/);
  assert.match((await organizerA(e1Url)).body, /Rascunho/);
  assert.doesNotMatch((await browser()('/')).body, new RegExp(e1.name));
  assert.equal(await listed(e1Url.split('/').at(-1)), undefined);
});

await step('evento com data de ontem é rejeitado, ao criar e ao editar', async () => {
  const past = { ...e1, name: `Passado ${Date.now()}`, startsAt: dateInput(-1) };
  assert.equal((await organizerA('/organizer/events', past)).status, 422);
  assert.equal((await organizerA(e1Url, past)).status, 422);
  assert.doesNotMatch((await organizerA('/organizer')).body, new RegExp(past.name));
});

await step('E1 publicado aparece na vitrine e na API', async () => {
  assert.equal((await organizerA(`${e1Url}/publish`, {})).status, 303);
  const card = await storefrontCard(browser(), e1.name);
  for (const text of [e1.venue, 'R\\$ 100,00']) assert.match(card, new RegExp(text));
  const { priceCents, availableSeats } = await listed(e1Url.split('/').at(-1));
  assert.deepEqual([priceCents, availableSeats], [10000, 2]);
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

// --- F04: passos 6 a 8 (API de parceiros) ---
// Ao fim do passo 8, E1 precisa de 2 ingressos ocupando vaga: o passo de lotação conta com isso.

let t2;
let t2Started;
let t3;

await step('API lista E1; compra com 0004 fica pendente e esgota o evento', async () => {
  // t1 ocupa uma das 2 vagas.
  const { name, startsAt, priceCents, availableSeats } = await listed(e1Id);
  assert.deepEqual([name, priceCents, availableSeats], [e1.name, 10000, 1]);
  assert.equal(startsAt, `${e1.startsAt}:00-03:00`);

  t2Started = Date.now();
  const response = await partnerBuy(e1Id, '4000000000000004');
  assert.equal(response.status, 202);
  assert.ok(Date.now() - t2Started < 1000, 'a compra esperou demais');
  t2 = response.body;
  assert.equal(t2.status, 'pending');
  assert.match(t2.code, /^[A-Z0-9]{8}$/);
  assert.equal((await listed(e1Id)).availableSeats, 0);
});

await step('antes de 30 s, a API dá 409 e a vitrine mostra "Ingressos esgotados"', async () => {
  const refused = await partnerBuy(e1Id, '4000000000000001');
  assert.deepEqual(refused, { status: 409, body: { error: 'sold_out' } });
  const card = await storefrontCard(buyer, e1.name);
  assert.match(card, /Ingressos esgotados/);
  assert.doesNotMatch(card, /<form/);
  const onStorefront = await buy(await newParticipant(), e1Id, '4000000000000001');
  assert.equal(onStorefront.status, 409);
  assert.match(onStorefront.body, /Ingressos esgotados/);
  assert.ok(Date.now() - t2Started < 30_000);
});

await step('após 45 s, T2 está recusado, há 1 vaga e a nova compra confirma', async () => {
  await new Promise((resolve) => setTimeout(resolve, t2Started + 45_000 - Date.now()));
  const { body } = await partner(`/tickets/${t2.ticketId}`);
  assert.deepEqual(body, {
    ticketId: t2.ticketId,
    code: t2.code,
    eventId: e1Id,
    status: 'declined',
    checkedIn: false,
  });
  assert.equal((await listed(e1Id)).availableSeats, 1);

  const response = await partnerBuy(e1Id, '4000000000000001');
  assert.equal(response.status, 202);
  t3 = response.body;
  assert.notEqual(t3.code, t1.code);
  await waitPartner(t3.ticketId, 'confirmed');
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

// --- F07: painel (passo 9) ---

await step('painel de E1: 3 confirmados e receita de R$ 350,00', async () => {
  assert.deepEqual(await panel(organizerA, e1Url), ['3', '0', '0', '0', 'R$ 350,00', '0']);
});

// --- fim F07 ---

// --- F05: passo 10 (check-in) ---

await step('check-in de T1 libera uma vez; T2 recusado e código inválido não entram', async () => {
  for (const [code, message] of [
    [t1.code, 'Entrada liberada'],
    [t1.code, 'Ingresso já utilizado'],
    [t2.code, 'Ingresso não confirmado'],
    ['ZZZZZZZZ', 'Ingresso inválido para este evento'],
  ]) {
    await checkIn(organizerA, e1Url, code, message);
  }
  assert.deepEqual(await panel(organizerA, e1Url), ['3', '0', '1', '0', 'R$ 350,00', '0']);
});

await step('check-in de T3, comprado pela API, aparece na consulta e no painel', async () => {
  assert.equal((await partner(`/tickets/${t3.ticketId}`)).body.checkedIn, false);
  await checkIn(organizerA, e1Url, t3.code, 'Entrada liberada');
  assert.equal((await partner(`/tickets/${t3.ticketId}`)).body.checkedIn, true);
  assert.deepEqual(await panel(organizerA, e1Url), ['3', '0', '2', '0', 'R$ 350,00', '0']);
});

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
      await page(`${e1Url}/checkin`, { code: t1.code }),
      await page(`${e1Url}/cancel`, {}),
    ]) {
      assert.equal(response.status, status);
      assert.doesNotMatch(response.body, secret);
    }
  }
  assert.match((await organizerA(e1Url)).body, secret);
});

await step('código de E2, do organizador B, é inválido no check-in de E1', async () => {
  const organizerB = await login(organizers[1], '/organizer');
  const fields = { ...e1, name: `E2 ${Date.now()}`, capacity: '1', price: '20' };
  const e2 = await publishedEvent(organizerB, fields);
  const bought = await partnerBuy(e2.id, '4000000000000001');
  assert.equal(bought.status, 202);
  await checkIn(organizerA, e1Url, bought.body.code, 'Ingresso inválido para este evento');
});

// --- F06: passos 12 a 14 (cancelamento) ---
// T5 e T6 vêm da API, que mostra o status deles; T7, pendente, cobre a compra pela vitrine.

const e3 = { ...e1, name: `E3 ${Date.now()}`, capacity: '5', price: '50' };
const e3Buyer = await newParticipant();
let e3Url;
let e3Id;
let t5;
let t6;
let t7;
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
  t5 = (await partnerBuy(e3Id, '4000000000000003')).body;
  t6 = (await partnerBuy(e3Id, '4000000000000001')).body;
  t7 = await purchase(e3Buyer, e3Id, '4000000000000003');
  await waitPartner(t6.ticketId, 'confirmed');

  assert.match((await organizerA(e3Url)).body, /Cancelar evento/);
  const cancelled = await organizerA(`${e3Url}/cancel`, {});
  assert.ok(Date.now() - t5BoughtAt < 30_000, 'T5 já não estava pendente');
  assert.equal(cancelled.status, 303);
  assert.equal(cancelled.location, e3Url);
});

await step(
  'E3 cancelado: fora da vitrine e da API, sem venda nem edição, estornos e cancelamentos',
  async () => {
    await Promise.all([
      waitPartner(t6.ticketId, 'refunded', 10_000),
      waitPartner(t5.ticketId, 'cancelled', 10_000),
      waitStatus(e3Buyer, t7.code, 'cancelado', 10_000),
    ]);
    assert.equal(await listed(e3Id), undefined);
    assert.deepEqual(await partnerBuy(e3Id, '4000000000000001'), {
      status: 404,
      body: { error: 'event_not_available' },
    });
    assert.equal(await storefrontCard(e3Buyer, e3.name), undefined);
    assert.equal((await buy(e3Buyer, e3Id, '4000000000000001')).status, 404);
    assert.equal((await myTickets(e3Buyer)).length, 1);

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
  assert.equal((await partner(`/tickets/${t5.ticketId}`)).body.status, 'cancelled');
  assert.equal((await partner(`/tickets/${t6.ticketId}`)).body.status, 'refunded');
  assert.deepEqual(
    (await myTickets(e3Buyer)).map(({ code, status }) => [code, status]),
    [[t7.code, 'cancelado']],
  );
});

// --- fim F06 ---

// --- F07: painel e check-in depois do cancelamento (passo 14) ---

await step(
  'check-in de C6 dá "Evento cancelado" e o painel de E3 zera, com 1 estornado',
  async () => {
    assert.match((await organizerA(e3Url)).body, /<p>Evento cancelado<\/p>/);
    await checkIn(organizerA, e3Url, t6.code, 'Evento cancelado');
    assert.deepEqual(await panel(organizerA, e3Url), ['0', '0', '0', '0', 'R$ 0,00', '1']);
  },
);

// --- fim F07 ---

// --- F04 e F07: passos 15 (rajada) e 16 (recusas da API) ---

await step('30 compras simultâneas para 5 vagas: 5×202, 25×409 e painel, em E4 e E5', async () => {
  for (const label of ['E4', 'E5']) {
    const name = `${label} ${Date.now()}`;
    const { url, id: eventId } = await publishedEvent(organizerA, {
      ...e1,
      name,
      capacity: '5',
      price: '10',
    });

    const responses = await Promise.all(
      Array.from({ length: 30 }, () => partnerBuy(eventId, '4000000000000001')),
    );
    const statuses = responses.map((response) => response.status).sort();
    assert.deepEqual(statuses, [...Array(5).fill(202), ...Array(25).fill(409)]);
    assert.equal((await listed(eventId)).availableSeats, 0);

    // F07: em até 10 s, o painel mostra 5 confirmados e 0 vagas.
    const deadline = Date.now() + 10_000;
    for (;;) {
      const [confirmed, pending, , available] = await panel(organizerA, url);
      assert.equal(available, '0');
      if (confirmed === '5' && pending === '0') break;
      assert.ok(Date.now() < deadline, `${label}: ${confirmed} confirmados após 10 s`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
});

await step('sem chave ou com chave errada dá 401; cartão "123", 422; ticket, 404', async () => {
  for (const key of [null, 'errada']) {
    for (const [path, body] of [
      ['/events'],
      [`/events/${e1Id}/purchases`, { buyerEmail: 'a@b.dev', cardNumber: '4000000000000001' }],
      [`/tickets/${t2.ticketId}`],
    ]) {
      const response = await partner(path, body, key);
      assert.deepEqual(response, { status: 401, body: { error: 'unauthorized' } });
    }
  }
  const invalid = await partnerBuy(e1Id, '123');
  assert.deepEqual(invalid, { status: 422, body: { error: 'invalid_request' } });
  const missing = await partner('/tickets/tkt_inexistente');
  assert.deepEqual(missing, { status: 404, body: { error: 'ticket_not_found' } });
});

// --- fim F04 e F07 ---
