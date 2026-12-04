import { readdir, readFile } from 'node:fs/promises';
import { pool } from './db.js';

const directory = new URL('../../migrations/', import.meta.url);
const LOCK_ID = 7_201_001;

/** Aplica `migrations/*.sql` em ordem de nome, cada uma uma só vez. */
export async function migrate(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));

    const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
    for (const file of files.filter((name) => !applied.has(name))) {
      await client.query('BEGIN');
      await client.query(await readFile(new URL(file, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
    }
  } finally {
    // Descartar a conexão solta a trava e desfaz uma migração que falhou no meio.
    client.release(true);
  }
}
