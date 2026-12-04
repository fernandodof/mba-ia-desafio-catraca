# AGENTS.md

Catraca: venda de ingressos para eventos pequenos, construída por agentes a partir de um brief. Responda e documente em português; identificadores no código em inglês, como no `GLOSSARY.md`.

## Onde começar

1. `PLANO.md`: produto, regras R01–R13, stack, features, waves, processo e issues.
2. `docs/aceite.md`: critérios obrigatórios e fluxo do avaliador.
3. Issues do GitHub: faça **uma por vez**, na ordem do número. Exceção: 06, 07 e 08 são paralelas.

## Comandos

No host bastam Docker com Compose, Git, Bash e Node LTS.

| Comando | O que faz |
|---|---|
| `scripts/up.sh` | Constrói, sobe, espera ficar saudável e imprime o endereço |
| `scripts/down.sh` | Derruba o ambiente deste checkout; `--volumes` apaga o banco |
| `scripts/gates.sh` | `tsc`, Biome e testes em containers, com Postgres descartável |
| `node scripts/avaliador.mjs` | Fluxo público do avaliador contra o ambiente no ar (`WEB`, `API`, `KEY`) |
| `bash -c '. scripts/env.sh && docker compose logs app'` | Logs do produto |

Cada checkout tem projeto Compose e banco próprios. Rode um `scripts/gates.sh` por checkout de cada vez. A porta é 3000 no checkout principal e derivada do caminho num worktree ligado; `WEB_PORT` no ambiente vence. Num worktree, passe `WEB` e `API` ao avaliador.

Para corrigir formatação no host: `npm ci && npx biome check --write`.

## Regras do código

- Cada área é um plugin Fastify, registrado em `src/app.ts` com uma linha por feature.
- Área protegida: `{ preHandler: requireRole('organizer' | 'participant') }` (`src/auth/guards.ts`). A sessão está em `request.user`.
- Páginas: `html` e `sendPage` (`src/html.ts`), que escapam o que é interpolado; campos de formulário por `formField`. Erro de formulário volta na própria página, com `reply.code(4xx)`.
- Toda escrita é `POST`; `GET` nunca muda estado (a proteção contra CSRF é o `SameSite=Lax` do cookie).
- Banco: SQL explícito com `pool`; várias escritas dependentes usam `transaction` (`src/db.ts`), e dentro dela use `client`, nunca `pool`; IDs por `newId`. Antes de mexer em ocupação, lotação ou cancelamento, leia o ADR 0002.
- Esquema: crie `migrations/NNN_nome.sql` com o próximo número. Migração já commitada não muda.
- Variáveis de ambiente só em `src/config.ts`; a chave de parceiro é `config.partnerApiKey`.
- Evento: "está à venda" é só `isOnSale` / `ON_SALE_SQL` (`src/events/model.ts`). Rota sobre um evento do organizador busca por `findOwnedEvent` (`lock: true` dentro de transação); `null` é 404, por `sendEventNotFound` (`src/events/manage.ts`).
- Página de gestão: responda com `sendManagePage` (`src/events/manage.ts`). F05, F06 e F07 editam só o próprio arquivo em `src/events/sections/`; as rotas de F05 e F06 vão em `checkinRoutes` e `cancelRoutes`, já registrados.
- Dinheiro em centavos e datas em `-03:00`: formate e leia por `src/format.ts`.
- Ingresso (`src/tickets/`): compra só por `purchaseTicket` (`purchase.ts`); tipo, rótulos, busca por id e código, `OCCUPYING_SQL` e vagas (`getSeats`, `listOnSaleEvents`, `AVAILABLE_SEATS_SQL`) em `model.ts`; resposta do gateway em `gateway.ts`. Mudança de status exige o status anterior no `WHERE` (ADR 0003).
- Cancelamento (`src/events/sections/cancel.ts`): marca o evento e muda os ingressos na mesma transação, num único `UPDATE` (ADR 0003). O avaliador espera 45 s de verdade duas vezes (passos da F04 e da F06).
- Painel (`src/events/sections/dashboard.ts`): os seis números saem de um único comando SQL, para serem do mesmo instante.
- Check-in é a marca `tickets.checked_in_at`, não um status; só `src/events/sections/checkin.ts` a escreve.
- Testes em `test/*.test.ts`, pela interface HTTP (`startApp` e `postForm` em `test/helpers.ts`). Os arquivos rodam em paralelo no mesmo banco: crie dados inéditos.
- Cada feature acrescenta os seus passos ao `scripts/avaliador.mjs` (só Node, sem dependências), no bloco comentado dela, usando os helpers do topo. Os passos seguem a ordem de `docs/aceite.md` e dependem dos anteriores.
- Nos testes, use `publishEvent`, `buyTicket` e `resolveGateway` de `test/helpers.ts`. O laço do gateway não roda neles, e os gates definem `GATEWAY_DELAY_SCALE` (só para testes).
- Dependência nova só com necessidade clara (`docs/adr/0001-stack.md`).

## Processo

- Um subagente por etapa: implementar (`ponytail`), revisar (`ponytail-review`), corrigir, avaliar, abrir PR (`pr`).
- Quem implementou não avalia. Relatório de avaliação commitado nunca é editado: crie outro.
- Merge autorizado sem pedir quando todos os checks passam (gates, CI quando existir, relatório mais recente aprovando tudo). Merge commit, sem squash, rebase ou amend. Depois, siga para a próxima issue.
- Skills do `mattpocock-skills` marcadas "Você" no `PLANO.md` não são chamadas nem imitadas passo a passo: faça o trabalho direto (`PLANO.md`, seção 11).
- Não publique o texto do curso (`ENUNCIADO.md` fica fora do Git).

## Mapa dos artefatos

| Caminho | Conteúdo |
|---|---|
| `README.md` | Como rodar, endereços, credenciais e chave de parceiro |
| `PLANO.md` | Produto, regras, processo e andamento |
| `GLOSSARY.md` | Termos do domínio e nomes no código |
| `docs/PRD.md` | Features, dependências, waves e critérios |
| `docs/aceite.md` | Critérios obrigatórios e fluxo do avaliador |
| `docs/adr/` | Decisões de arquitetura |
| `docs/features/Fxx-*/` | Spec, plano, contrato e `avaliacoes/` de cada feature |
| `docs/estado.json` | Status e último relatório de cada feature |
| `docs/pesquisa/` | Pesquisas que embasam decisões |
| `docs/agents/` | Uso do tracker e dos documentos de domínio |
| `src/` | `app.ts` (rotas), `server.ts` (migra, semeia, escuta), `config.ts`, `db.ts`, `migrate.ts`, `seed.ts`, `html.ts`, `format.ts`, `storefront.ts`, `api/` (parceiros), `auth/`, `events/`, `tickets/` |
| `migrations/` | Esquema do banco, em ordem |
| `test/` | Testes automatizados |
| `scripts/`, `compose.yaml`, `compose.gates.yaml`, `Dockerfile` | Ambiente e gates |
| `.github/workflows/gates.yml` | CI no Linux |

## Agent skills

### Issue tracker

Issues no GitHub, via `gh`. Ver `docs/agents/issue-tracker.md`.

### Domain docs

Contexto único: `GLOSSARY.md` e `docs/adr/`. Ver `docs/agents/domain.md`.
