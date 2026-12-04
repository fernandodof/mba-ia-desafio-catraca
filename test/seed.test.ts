import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { seed } from '../src/seed.js';
import { startApp } from './helpers.js';

startApp();

async function accountsByRole() {
  const { rows } = await pool.query(
    `SELECT role, count(*)::int AS total FROM users
     WHERE email LIKE '%@catraca.dev' GROUP BY role ORDER BY role`,
  );
  return rows;
}

// Consulta o banco direto: não há tela que liste contas. A entrada de cada conta
// da seed é testada pela interface em accounts.test.ts.
test('migrar e semear de novo não falha nem duplica as contas da seed', async () => {
  await Promise.all([migrate(), migrate()]);
  await seed();
  await seed();

  assert.deepEqual(await accountsByRole(), [
    { role: 'organizer', total: 2 },
    { role: 'participant', total: 1 },
  ]);
});
