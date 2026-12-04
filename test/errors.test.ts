import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.js';

test('erro 500 não vaza a mensagem interna; 4xx passa', async (t) => {
  const app = await buildApp();
  t.after(() => app.close());
  app.get('/falha', () => {
    throw new Error('detalhe interno');
  });

  const failure = await app.inject('/falha');
  assert.equal(failure.statusCode, 500);
  assert.deepEqual(failure.json(), { error: 'internal_error' });

  const unsupported = await app.inject({
    method: 'POST',
    url: '/login',
    headers: { 'content-type': 'application/xml' },
    payload: '<a/>',
  });
  assert.equal(unsupported.statusCode, 415);
  assert.match(unsupported.json().message, /Unsupported Media Type/);
});
