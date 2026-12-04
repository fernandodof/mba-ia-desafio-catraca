import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type pg from 'pg';
import { newId, pool, transaction } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { newAccount } from './helpers.js';

before(migrate);
after(() => pool.end());

async function insertUser(client: pg.PoolClient): Promise<string> {
  const id = newId('usr');
  const { name, email } = newAccount();
  await client.query(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES ($1, $2, $3, 'x', 'participant')`,
    [id, name, email],
  );
  return id;
}

async function userExists(id: string): Promise<boolean> {
  const { rowCount } = await pool.query('SELECT 1 FROM users WHERE id = $1', [id]);
  return rowCount === 1;
}

test('erro no meio da transação faz ROLLBACK', async () => {
  let id = '';
  const work = transaction(async (client) => {
    id = await insertUser(client);
    throw new Error('desiste');
  });

  await assert.rejects(work, /desiste/);
  assert.equal(await userExists(id), false);
});

test('conexão encerrada no meio da transação rejeita sem derrubar o processo', async () => {
  let id = '';
  const work = transaction(async (client) => {
    id = await insertUser(client);
    const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    const ended = new Promise((resolve) => client.once('end', resolve));
    await pool.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
    // A queda chega com a conexão parada, entre duas queries.
    await ended;
    await client.query('SELECT 1');
  });

  await assert.rejects(work);
  // O pool descartou a conexão morta e o ROLLBACK que falhou não escondeu o erro.
  assert.equal(await userExists(id), false);
});
