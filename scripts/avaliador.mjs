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
