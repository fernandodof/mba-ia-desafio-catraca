import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedAccounts } from '../src/seed.js';
import { loggedInAs, newAccount, postForm, sessionCookie, startApp } from './helpers.js';

const app = startApp();
const AREA = /Área do organizador/;

const openArea = (cookies: Record<string, string> = {}) =>
  app().inject({ url: '/organizer', cookies });

test('visitante é mandado para /login, sem conteúdo da área (R13)', async () => {
  const anonymous: Record<string, string>[] = [{}, { sid: 'token-inventado' }];
  for (const cookies of anonymous) {
    const response = await openArea(cookies);

    assert.equal(response.statusCode, 303);
    assert.equal(response.headers.location, '/login');
    assert.doesNotMatch(response.body, AREA);
  }
});

test('participante recebe 403, mesmo pedindo role=organizer no cadastro (R13)', async () => {
  const signup = await postForm(app(), '/signup', { ...newAccount(), role: 'organizer' });

  const response = await openArea(sessionCookie(signup));

  assert.equal(response.statusCode, 403);
  assert.doesNotMatch(response.body, AREA);
});

test('os dois organizadores da seed chegam à área; depois de sair, o cookie não vale', async () => {
  for (const account of seedAccounts.filter(({ role }) => role === 'organizer')) {
    const cookies = await loggedInAs(app(), account);
    const response = await openArea(cookies);
    assert.equal(response.statusCode, 200);
    assert.match(response.body, AREA);

    await postForm(app(), '/logout', {}, cookies);
    assert.equal((await openArea(cookies)).statusCode, 303);
  }
});
