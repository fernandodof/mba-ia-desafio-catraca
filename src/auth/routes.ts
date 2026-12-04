import type { FastifyInstance, FastifyReply } from 'fastify';
import { newId, pool } from '../db.js';
import { formField, html, sendPage } from '../html.js';
import { hashPassword, verifyPassword } from './password.js';
import { endSession, type Role, startSession } from './session.js';

const MIN_PASSWORD = 8;
const homeOf: Record<Role, string> = { participant: '/', organizer: '/organizer' };

function signupPage(reply: FastifyReply, name = '', email = '', error?: string) {
  return sendPage(
    reply,
    'Criar conta',
    html`${error && html`<p role="alert">${error}</p>`}
      <form method="post" action="/signup">
        <p><label>Nome <input name="name" value="${name}" maxlength="100" autocomplete="name" required></label></p>
        <p><label>E-mail <input type="email" name="email" value="${email}" maxlength="254" autocomplete="email" required></label></p>
        <p><label>Senha (mínimo de ${MIN_PASSWORD} caracteres) <input type="password" name="password" minlength="${MIN_PASSWORD}" autocomplete="new-password" required></label></p>
        <button>Criar conta</button>
      </form>`,
  );
}

function loginPage(reply: FastifyReply, email = '', error?: string) {
  return sendPage(
    reply,
    'Entrar',
    html`${error && html`<p role="alert">${error}</p>`}
      <form method="post" action="/login">
        <p><label>E-mail <input type="email" name="email" value="${email}" autocomplete="email" required></label></p>
        <p><label>Senha <input type="password" name="password" autocomplete="current-password" required></label></p>
        <button>Entrar</button>
      </form>`,
  );
}

/** Formato e tamanho de e-mail; recusa o byte nulo, que o Postgres não aceita. */
export const isEmail = (value: string) =>
  value.length <= 254 && !value.includes('\0') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function signupError(name: string, email: string, password: string): string | undefined {
  if (!name || name.length > 100) return 'Informe um nome de até 100 caracteres.';
  if (!isEmail(email)) return 'Informe um e-mail válido.';
  if (password.length < MIN_PASSWORD) {
    return `A senha precisa de ao menos ${MIN_PASSWORD} caracteres.`;
  }
}

export async function authRoutes(app: FastifyInstance) {
  app.get('/signup', (_request, reply) => signupPage(reply));

  app.post('/signup', async (request, reply) => {
    const name = formField(request.body, 'name').trim();
    const email = formField(request.body, 'email').trim();
    const password = formField(request.body, 'password');

    const error = signupError(name, email, password);
    if (error) return signupPage(reply.code(400), name, email, error);

    // O papel é fixo: um `role` enviado no formulário é ignorado.
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'participant') ON CONFLICT DO NOTHING RETURNING id`,
      [newId('usr'), name, email, await hashPassword(password)],
    );
    if (!rows[0]) {
      return signupPage(reply.code(409), name, email, 'Já existe uma conta com este e-mail.');
    }

    await startSession(reply, rows[0].id);
    return reply.redirect(homeOf.participant, 303);
  });

  app.get('/login', (_request, reply) => loginPage(reply));

  app.post('/login', async (request, reply) => {
    const email = formField(request.body, 'email').trim();
    const password = formField(request.body, 'password');

    const { rows } = await pool.query<{ id: string; password_hash: string; role: Role }>(
      'SELECT id, password_hash, role FROM users WHERE lower(email) = lower($1)',
      [email],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return loginPage(reply.code(401), email, 'E-mail ou senha inválidos.');
    }

    await startSession(reply, user.id);
    return reply.redirect(homeOf[user.role], 303);
  });

  app.post('/logout', async (request, reply) => {
    await endSession(request, reply);
    return reply.redirect('/', 303);
  });
}
