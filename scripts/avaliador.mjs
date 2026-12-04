#!/usr/bin/env node
// Reproduz o fluxo público de docs/aceite.md contra um ambiente já no ar.
// Pode rodar várias vezes. Cada feature acrescenta os seus passos no fim.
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
