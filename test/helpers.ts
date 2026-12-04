import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { seed } from '../src/seed.js';

/** Sobe o app sobre o Postgres dos gates e fecha tudo no fim do arquivo de teste. */
export function startApp(): () => FastifyInstance {
  let app: FastifyInstance;
  before(async () => {
    await migrate();
    await seed();
    app = await buildApp();
  });
  after(async () => {
    await app.close();
    await pool.end();
  });
  return () => app;
}

type Cookies = Record<string, string>;

export function postForm(
  app: FastifyInstance,
  url: string,
  fields: Record<string, string>,
  cookies: Cookies = {},
) {
  return app.inject({
    method: 'POST',
    url,
    cookies,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams(fields).toString(),
  });
}

/** Cookie de sessão que a resposta definiu, no formato aceito por `inject`. */
export function sessionCookie(response: { cookies: { name: string; value: string }[] }): Cookies {
  const sid = response.cookies.find((cookie) => cookie.name === 'sid')?.value;
  assert.ok(sid, 'a resposta não definiu o cookie de sessão');
  return { sid };
}

/** Dados de cadastro com e-mail inédito: os arquivos de teste dividem o mesmo banco. */
export function newAccount() {
  const suffix = randomUUID().slice(0, 8);
  return {
    name: `Pessoa ${suffix}`,
    email: `pessoa-${suffix}@exemplo.dev`,
    password: 'senha-de-teste',
  };
}

/** Entra com a conta e devolve o cookie. Para contas da seed, passe `seedAccounts[i]`. */
export async function loggedInAs(
  app: FastifyInstance,
  { email, password }: { email: string; password: string },
): Promise<Cookies> {
  return sessionCookie(await postForm(app, '/login', { email, password }));
}
