# F01: base, contas, acesso e harness — spec

PRD: F01-C1 a F01-C9. Decisão de stack: `docs/adr/0001-stack.md`.

## Pilha

Node 22, TypeScript estrito (ESM) compilado com `tsc`, Fastify com `@fastify/cookie` e `@fastify/formbody`, `pg`. Testes com `node:test`, lint com Biome. Postgres 17. `package-lock.json` commitado. Sem outras dependências sem necessidade clara.

## Layout

```text
src/app.ts         monta o Fastify e registra um plugin por área (uma linha por feature)
src/server.ts      migra, semeia e escuta
src/config.ts      variáveis de ambiente
src/db.ts          pool e helper de transação
src/migrate.ts     aplica migrations/*.sql em ordem, uma vez, sob advisory lock
src/seed.ts        contas da seed, idempotente
src/html.ts        template com escape automático e layout
src/auth/          senha, sessão, guardas, rotas de conta
migrations/        001_contas.sql, ...
test/              testes pela interface HTTP, contra Postgres real
```

## Ambiente

- `compose.yaml`: `db` (sem porta publicada) e `app`. Volume nomeado por projeto Compose. `app` só fica saudável quando `GET /health` responde 200 com o banco acessível.
- `scripts/up.sh`: constrói, sobe, espera ficar saudável (`--wait`) e imprime o endereço. `scripts/down.sh`: derruba tudo do projeto (mantém o volume; `--volumes` apaga). `scripts/gates.sh`: roda em containers, com Postgres descartável e sem publicar porta: `tsc`, Biome e testes; sai com código diferente de zero em qualquer falha e não deixa container para trás.
- Nada além de Docker, Git, Bash e Node LTS no host.
- Isolamento por worktree: `scripts/env.sh` define `COMPOSE_PROJECT_NAME` a partir do caminho do checkout e `WEB_PORT`: 3000 no checkout principal, porta derivada do caminho num worktree ligado. `WEB_PORT` no ambiente sempre vence.
- Produto e API de parceiros no mesmo serviço: `$WEB` = `$API` = `http://localhost:3000`.
- `PARTNER_API_KEY` tem valor de desenvolvimento no `compose.yaml`; não há chave real.
- CI (`.github/workflows/gates.yml`, Ubuntu): gates, subir, `scripts/avaliador.mjs`, derrubar, subir de novo, `avaliador.mjs`, derrubar.

## Contas e acesso

- `users(id, name, email único sem diferenciar maiúsculas, password_hash, role 'participant'|'organizer', created_at)`; `sessions(token_hash, user_id, expires_at)`.
- IDs de texto com prefixo (`usr_`, depois `evt_`, `tkt_`) e sufixo aleatório.
- Senha com `scrypt` de `node:crypto`, sal por conta, comparação em tempo constante. Mínimo de 8 caracteres.
- Sessão: token aleatório no cookie `sid` (HttpOnly, SameSite=Lax); no banco só o hash. Sair apaga a sessão no servidor.
- O cadastro pela tela cria sempre `participant`, ignorando qualquer `role` enviado.
- Guarda por papel, reutilizável: sem sessão em área protegida redireciona para `/login`; com papel errado responde 403.
- Rotas: `GET /` (provisória, a F02 põe a vitrine), `GET|POST /signup`, `GET|POST /login`, `POST /logout`, `GET /organizer` (área do organizador), `GET /health`.
- Interface em português. Erros de formulário voltam na própria página, com status 4xx.

## Seed

Roda a cada subida. Dois organizadores e um participante, com e-mails e senhas de desenvolvimento fixos, publicados no README. Rodar de novo não falha nem duplica.

## Script do avaliador

`scripts/avaliador.mjs` (só Node, sem dependências) reproduz o fluxo público de `docs/aceite.md` contra um ambiente já no ar (`WEB`, `API`, `KEY` com padrões locais). Nasce com o que a F01 permite: produto acessível, contas da seed entram, conta nova se cria, área do organizador barrada. Cada feature acrescenta os seus passos.
