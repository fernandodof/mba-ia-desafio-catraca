import type { FastifyReply } from 'fastify';

/** Trecho de HTML já seguro. Só se cria com o template `html`. */
class Html {
  constructor(readonly value: string) {}
}

export type { Html };

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function render(value: unknown): string {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (char) => entities[char] as string);
}

/**
 * Template que escapa tudo o que é interpolado, exceto outro `html`. Listas são concatenadas;
 * `null`, `undefined` e `false` somem. Atributos interpolados precisam estar entre aspas.
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Html {
  return new Html(String.raw({ raw: strings }, ...values.map(render)));
}

/** Responde a página no layout comum. Para erro, defina o status antes: `reply.code(400)`. */
export function sendPage(reply: FastifyReply, title: string, content: Html) {
  const { user } = reply.request;
  const nav = user
    ? html`<span>${user.name}</span>
        ${user.role === 'organizer' && html`<a href="/organizer">Área do organizador</a>`}
        ${user.role === 'participant' && html`<a href="/tickets">Meus ingressos</a>`}
        <form method="post" action="/logout"><button>Sair</button></form>`
    : html`<a href="/login">Entrar</a> <a href="/signup">Criar conta</a>`;

  const page = html`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Catraca</title>
</head>
<body>
  <header><nav><a href="/">Catraca</a> ${nav}</nav></header>
  <main>
    <h1>${title}</h1>
    ${content}
  </main>
</body>
</html>`;
  return reply.type('text/html; charset=utf-8').send(page.value);
}

/** Campo de um corpo de requisição como texto; ausente ou repetido vira ''. */
export function formField(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null | undefined)?.[name];
  // O Postgres não aceita o byte nulo em texto.
  return typeof value === 'string' ? value.replaceAll('\0', '') : '';
}
