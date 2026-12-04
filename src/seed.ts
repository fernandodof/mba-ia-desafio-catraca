import { hashPassword } from './auth/password.js';
import { newId, pool } from './db.js';

// Credenciais de desenvolvimento, publicadas no README.
export const seedAccounts = [
  {
    name: 'Organizadora A',
    email: 'organizador-a@catraca.dev',
    password: 'catraca-organizador-a',
    role: 'organizer',
  },
  {
    name: 'Organizador B',
    email: 'organizador-b@catraca.dev',
    password: 'catraca-organizador-b',
    role: 'organizer',
  },
  {
    name: 'Participante',
    email: 'participante@catraca.dev',
    password: 'catraca-participante',
    role: 'participant',
  },
] as const;

/** Cria as contas que faltam; as existentes ficam como estão. */
export async function seed(): Promise<void> {
  for (const { name, email, password, role } of seedAccounts) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [newId('usr'), name, email, await hashPassword(password), role],
    );
  }
}
