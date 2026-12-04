import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../db.js';

export type Role = 'participant' | 'organizer';
export type User = { id: string; name: string; email: string; role: Role };

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

const COOKIE = 'sid';
const TTL_SECONDS = 7 * 24 * 60 * 60;
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' } as const;

// O banco guarda só o hash: um vazamento da tabela não entrega sessões.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function startSession(reply: FastifyReply, userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, TTL_SECONDS],
  );
  reply.setCookie(COOKIE, token, { ...cookieOptions, maxAge: TTL_SECONDS });
}

export async function endSession(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[COOKIE];
  // POST de outro site chega sem o cookie (SameSite=Lax): não pode apagar o do navegador.
  if (!token) return;
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  reply.clearCookie(COOKIE, cookieOptions);
}

/** Hook `onRequest`: preenche `request.user` a partir do cookie; a API não usa sessão. */
export async function loadUser(request: FastifyRequest): Promise<void> {
  const token = request.cookies[COOKIE];
  if (!token || request.url.startsWith('/api/')) return;
  const { rows } = await pool.query<User>(
    `SELECT u.id, u.name, u.email, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  request.user = rows[0] ?? null;
}
