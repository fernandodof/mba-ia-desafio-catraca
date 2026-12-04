import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isEmail } from '../src/auth/routes.js';
import { pool } from '../src/db.js';
import { seedAccounts } from '../src/seed.js';
import { loggedInAs, newAccount, postForm, sessionCookie, startApp } from './helpers.js';

const app = startApp();

/** Quem a página diz que está logado; a provisória `/` mostra o nome no cabeçalho. */
async function homeFor(cookies: Record<string, string>) {
  return (await app().inject({ url: '/', cookies })).body;
}

test('isEmail aceita endereço comum e recusa malformado, longo ou com byte nulo', () => {
  assert.ok(isEmail('a@b.dev'));
  for (const bad of ['', 'a@b', 'a b@c.dev', 'a\0@b.dev', `${'a'.repeat(250)}@b.dev`]) {
    assert.ok(!isEmail(bad), JSON.stringify(bad));
  }
});

test('cadastro cria participante, entra, sai e entra de novo', async () => {
  const account = newAccount();

  const signup = await postForm(app(), '/signup', account);
  assert.equal(signup.statusCode, 303);
  assert.equal(signup.headers.location, '/');
  const first = sessionCookie(signup);
  assert.match(await homeFor(first), new RegExp(account.name));

  const logout = await postForm(app(), '/logout', {}, first);
  assert.equal(logout.statusCode, 303);
  assert.doesNotMatch(await homeFor(first), new RegExp(account.name));

  const again = await loggedInAs(app(), account);
  assert.match(await homeFor(again), new RegExp(account.name));
});

test('sessão expirada não identifica ninguém', async () => {
  const account = newAccount();
  const cookies = sessionCookie(await postForm(app(), '/signup', account));

  // Só a sessão desta conta: os arquivos de teste dividem o mesmo banco.
  await pool.query(
    `UPDATE sessions SET expires_at = now() - interval '1 second'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
    [account.email],
  );

  assert.doesNotMatch(await homeFor(cookies), new RegExp(account.name));
});

test('sair sem cookie não mexe no cookie do navegador', async () => {
  const response = await postForm(app(), '/logout', {});

  assert.equal(response.statusCode, 303);
  assert.equal(response.headers['set-cookie'], undefined);
});

test('o cookie de sessão é HttpOnly e SameSite=Lax', async () => {
  const signup = await postForm(app(), '/signup', newAccount());

  assert.match(String(signup.headers['set-cookie']), /^sid=[^;]+;.*HttpOnly.*SameSite=Lax/);
});

test('e-mail repetido é rejeitado, sem diferenciar maiúsculas', async () => {
  const account = newAccount();
  await postForm(app(), '/signup', account);

  const repeated = await postForm(app(), '/signup', {
    ...account,
    email: account.email.toUpperCase(),
  });

  assert.equal(repeated.statusCode, 409);
  assert.match(repeated.body, /Já existe uma conta com este e-mail/);
  assert.equal(repeated.headers['set-cookie'], undefined);
});

test('cadastro com dados inválidos volta à própria página com 400', async () => {
  const invalid = [
    { name: '   ' },
    { name: 'a'.repeat(101) },
    { email: 'sem-arroba' },
    { email: `${'a'.repeat(250)}@x.dev` },
    { password: '1234567' },
    { password: '' },
  ];
  for (const fields of invalid) {
    const response = await postForm(app(), '/signup', { ...newAccount(), ...fields });
    assert.equal(response.statusCode, 400, JSON.stringify(fields));
    assert.match(response.body, /<form method="post" action="\/signup"/);
    assert.equal(response.headers['set-cookie'], undefined);
  }
});

test('o que o visitante digita aparece escapado', async () => {
  const response = await postForm(app(), '/signup', {
    ...newAccount(),
    name: '"><script>alert(1)</script>',
    password: 'curta',
  });

  assert.doesNotMatch(response.body, /<script>/);
  assert.match(response.body, /&quot;&gt;&lt;script&gt;/);
});

test('senha errada e conta inexistente não entram', async () => {
  const account = newAccount();
  await postForm(app(), '/signup', account);

  for (const attempt of [
    { email: account.email, password: 'senha-errada' },
    { email: 'ninguem@exemplo.dev', password: account.password },
    { email: '', password: '' },
  ]) {
    const response = await postForm(app(), '/login', attempt);
    assert.equal(response.statusCode, 401);
    assert.match(response.body, /E-mail ou senha inválidos/);
    assert.equal(response.headers['set-cookie'], undefined);
  }
});

test('cada conta da seed entra', async () => {
  for (const account of seedAccounts) {
    const response = await postForm(app(), '/login', account);

    assert.equal(response.statusCode, 303, account.email);
    assert.equal(response.headers.location, account.role === 'organizer' ? '/organizer' : '/');
  }
});

test('as páginas de entrada e cadastro abrem sem login', async () => {
  for (const path of ['/login', '/signup']) {
    const response = await app().inject(path);

    assert.equal(response.statusCode, 200);
    assert.match(String(response.headers['content-type']), /^text\/html/);
    assert.match(response.body, new RegExp(`<form method="post" action="${path}"`));
  }
});
