import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
});

// Sem este ouvinte, o reinício do banco derruba o processo por uma conexão ociosa.
pool.on('error', (error) => console.error('Conexão ociosa com o banco caiu:', error.message));

/** Roda `work` numa transação (Read Committed): COMMIT no sucesso, ROLLBACK em qualquer erro. */
export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  // Conexão em uso não tem ouvinte do pool: sem este, a queda dela derruba o processo.
  const discard = () => {
    broken = true;
  };
  client.on('error', discard);
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(discard);
    throw error;
  } finally {
    client.off('error', discard);
    client.release(broken);
  }
}

/** ID de texto com prefixo (`usr_`, `evt_`, `tkt_`) e sufixo aleatório. */
export function newId(prefix: 'usr' | 'evt' | 'tkt'): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}
