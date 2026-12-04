import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const app = startApp();

test('GET /health responde 200 com o banco acessível', async () => {
  const response = await app().inject('/health');

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});
