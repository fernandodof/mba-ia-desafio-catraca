import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { pool } from '../src/db.js';
import { seedAccounts } from '../src/seed.js';
import {
  createEvent,
  loggedInAs,
  newAccount,
  newEvent,
  postForm,
  sessionCookie,
  signupParticipant,
  startApp,
} from './helpers.js';

const app = startApp();

const asOrganizerA = () => loggedInAs(app(), seedAccounts[0]);

const storefront = async () => (await app().inject('/')).body;
const manage = (url: string, cookies = {}) => app().inject({ url, cookies });

const storedEvents = async (name: string) =>
  (await pool.query('SELECT price_cents FROM events WHERE name = $1', [name])).rows;

const yesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 16);

test('o evento nasce rascunho, fora da vitrine; publicado, aparece sem login (F02-C3)', async () => {
  const cookies = await asOrganizerA();
  const event = newEvent({ price: '1234,5' });

  const created = await postForm(app(), '/organizer/events', event, cookies);
  assert.equal(created.statusCode, 303);
  const url = String(created.headers.location);
  assert.match(url, /^\/organizer\/events\/evt_\w+$/);
  assert.doesNotMatch(await storefront(), new RegExp(event.name));
  const { rows } = await pool.query('SELECT starts_at FROM events WHERE name = $1', [event.name]);
  assert.equal(rows[0]?.starts_at.toISOString(), '2099-03-15T23:30:00.000Z');

  assert.equal((await postForm(app(), `${url}/publish`, {}, cookies)).statusCode, 303);

  const page = await storefront();
  for (const text of [event.name, '15/03/2099 às 20:30', 'Sala Um', 'R\\$ 1\\.234,50']) {
    assert.match(page, new RegExp(text));
  }
});

test('preço em reais vira centavos exatos (F02-C1)', async () => {
  for (const [price, cents] of [
    ['100', 10000],
    ['99,90', 9990],
    ['0.01', 1],
    ['150,00', 15000],
    ['21474836.47', 2147483647],
  ] as const) {
    const { event } = await createEvent(app(), { price });
    assert.deepEqual(await storedEvents(event.name), [{ price_cents: cents }], price);
  }
});

const invalid: [string, string][] = [
  ['name', '   '],
  ['name', 'x'.repeat(101)],
  ['venue', ''],
  ['venue', 'x'.repeat(201)],
  ...['', '0', '-1', '1.5', '1e3', 'abc', '2147483648', '9'.repeat(400)].map(
    (value): [string, string] => ['capacity', value],
  ),
  ...['', '0', '0,00', '-5', '1,999', '1.000,00', 'abc', '21474836.48', '9'.repeat(400)].map(
    (value): [string, string] => ['price', value],
  ),
  ...['', 'amanhã', '2099-02-30T10:00', '2099-13-01T10:00', '2099-01-01T24:00', yesterday()].map(
    (value): [string, string] => ['startsAt', value],
  ),
];

test('valores fora de R01 dão 422 ao criar e ao editar, sem gravar (F02-C1, F02-C2)', async () => {
  const { cookies, event, url } = await createEvent(app());
  const before = (await manage(url, cookies)).body;

  for (const [field, value] of invalid) {
    const attempt = newEvent({ [field]: value });
    const label = `${field}=${value.slice(0, 20)}`;

    const created = await postForm(app(), '/organizer/events', attempt, cookies);
    assert.equal(created.statusCode, 422, label);
    assert.match(created.body, /role="alert"/);
    assert.equal((await storedEvents(attempt.name)).length, 0, label);

    const edited = await postForm(app(), url, { ...event, [field]: value }, cookies);
    assert.equal(edited.statusCode, 422, label);
  }
  assert.equal((await manage(url, cookies)).body, before);
});

test('o erro de validação repõe o que foi digitado', async () => {
  const { cookies, url } = await createEvent(app());
  const typed = newEvent({ capacity: 'muitas', price: '1,999' });

  for (const target of ['/organizer/events', url]) {
    const response = await postForm(app(), target, typed, cookies);
    for (const value of Object.values(typed)) {
      assert.match(response.body, new RegExp(`value="${value}"`));
    }
  }
});

test('editar muda a gestão e a vitrine; publicar duas vezes não erra (F02-C4, F02-C7)', async () => {
  const { cookies, event, url } = await createEvent(app());
  for (let i = 0; i < 2; i += 1) {
    assert.equal((await postForm(app(), `${url}/publish`, {}, cookies)).statusCode, 303);
  }
  const changed = newEvent({ price: '150', capacity: '3', venue: 'Sala Dois' });

  const response = await postForm(app(), url, changed, cookies);
  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.location, url);

  const page = (await manage(url, cookies)).body;
  for (const text of [changed.name, 'Publicado', 'Sala Dois', 'R\\$ 150,00', '<dd>3</dd>']) {
    assert.match(page, new RegExp(text));
  }
  assert.doesNotMatch(page, /Publicar</);
  const front = await storefront();
  assert.match(front, new RegExp(changed.name));
  assert.doesNotMatch(front, new RegExp(event.name));
});

test('só o dono vê e opera o evento (F02-C5, X01)', async () => {
  const { event, url } = await createEvent(app());
  const other = await loggedInAs(app(), seedAccounts[1]);
  const participant = sessionCookie(await postForm(app(), '/signup', newAccount()));
  const missing = '/organizer/events/evt_000000000000000000000000';
  const secret = new RegExp(event.name);

  assert.doesNotMatch((await manage('/organizer', other)).body, secret);
  assert.match((await manage('/organizer', await asOrganizerA())).body, secret);

  // Alheio e inexistente: a mesma resposta, também com campos inválidos.
  for (const path of ['', '/publish']) {
    for (const fields of path ? [{}] : [newEvent(), newEvent({ price: 'abc' })]) {
      const alien = await postForm(app(), url + path, fields, other);
      const none = await postForm(app(), missing + path, fields, other);
      assert.equal(alien.statusCode, 404);
      assert.equal(none.statusCode, 404);
      assert.equal(alien.body, none.body);
    }
  }
  const alien = await manage(url, other);
  assert.equal(alien.statusCode, 404);
  assert.equal(alien.body, (await manage(missing, other)).body);
  assert.doesNotMatch(alien.body, secret);
  assert.equal((await manage('/organizer/events/evt_%00', other)).statusCode, 404);

  for (const [cookies, status] of [
    [{}, 303],
    [participant, 403],
  ] as const) {
    const attempts = [
      await manage('/organizer/events/new', cookies),
      await manage(url, cookies),
      await postForm(app(), url, newEvent(), cookies),
      await postForm(app(), `${url}/publish`, {}, cookies),
    ];
    const attempt = newEvent();
    attempts.push(await postForm(app(), '/organizer/events', attempt, cookies));
    for (const response of attempts) {
      assert.equal(response.statusCode, status);
      assert.doesNotMatch(response.body, secret);
    }
    assert.equal((await storedEvents(attempt.name)).length, 0);
  }

  const page = (await manage(url, await asOrganizerA())).body;
  assert.match(page, secret);
  assert.match(page, /Rascunho/);
});

test('cancelado sai da vitrine e não aceita edição nem publicação (F02-C6, F02-C7)', async () => {
  const { cookies, event, url } = await createEvent(app());
  await postForm(app(), `${url}/publish`, {}, cookies);
  // Não há tela de cancelamento antes da F06.
  await pool.query('UPDATE events SET cancelled_at = now() WHERE name = $1', [event.name]);

  assert.doesNotMatch(await storefront(), new RegExp(event.name));
  for (const [path, fields] of [
    ['', newEvent()],
    ['', newEvent({ price: 'abc' })],
    ['/publish', {}],
  ] as const) {
    const response = await postForm(app(), url + path, fields, cookies);
    assert.equal(response.statusCode, 409);
  }
  const page = (await manage(url, cookies)).body;
  assert.match(page, new RegExp(event.name));
  assert.match(page, /Cancelado/);
  assert.doesNotMatch(page, new RegExp(`action="${url}`));
});

test('editar e publicar esperam a trava do evento e veem o cancelamento (ADR 0002)', async () => {
  for (const path of ['', '/publish']) {
    const { cookies, event, url } = await createEvent(app());
    await postForm(app(), `${url}/publish`, {}, cookies);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE events SET cancelled_at = now() WHERE name = $1
         RETURNING pg_backend_pid() AS pid`,
        [event.name],
      );
      // `then` dispara a requisição já; ela só responde depois do COMMIT.
      const response = postForm(app(), url + path, newEvent(), cookies).then((r) => r);

      const blocked = 'SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))';
      for (let i = 0; (await pool.query(blocked, [rows[0]?.pid])).rowCount === 0; i += 1) {
        assert.ok(i < 500, 'a requisição não esperou a trava');
        await setTimeout(10);
      }
      await client.query('COMMIT');
      assert.equal((await response).statusCode, 409);
    } finally {
      // Descarta a conexão: se algo falhou, a transação aberta morre com ela.
      client.release(true);
    }
  }
});

test('nome e local aparecem como texto na vitrine, na lista e na gestão', async () => {
  const id = randomUUID().slice(0, 8);
  const { cookies, url } = await createEvent(app(), {
    name: `<script>n${id}</script>`,
    venue: `<script>v${id}</script>`,
  });
  await postForm(app(), `${url}/publish`, {}, cookies);

  for (const page of [
    await storefront(),
    (await manage('/organizer', cookies)).body,
    (await manage(url, cookies)).body,
  ]) {
    assert.match(page, new RegExp(`&lt;script&gt;n${id}`));
    assert.doesNotMatch(page, new RegExp(`<script>[nv]${id}`));
  }
});

test('GET na URL de uma ação volta à gestão, com a mesma guarda e sem mudar o evento', async () => {
  const { url, cookies } = await createEvent(app());
  const participant = await signupParticipant(app());

  for (const action of ['publish', 'checkin', 'cancel']) {
    const get = (session: Record<string, string>) =>
      app().inject({ url: `${url}/${action}`, cookies: session });

    const owner = await get(cookies);
    assert.deepEqual([owner.statusCode, owner.headers.location], [303, url]);
    const visitor = await get({});
    assert.deepEqual([visitor.statusCode, visitor.headers.location], [303, '/login']);
    assert.equal((await get(participant.cookies)).statusCode, 403);
  }
  assert.match((await app().inject({ url, cookies })).body, /Rascunho/);
});
