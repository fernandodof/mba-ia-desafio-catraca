# Catraca

Venda de ingressos para eventos pequenos: contas, entrada e saída, eventos (criar, editar, publicar e cancelar com estorno), vitrine, compra com gateway simulado, "Meus ingressos", API de parceiros, check-in e painel do evento. Features em `docs/PRD.md`.

## Como rodar

Precisa de Docker com Compose, Git, Bash e Node LTS, em macOS ou Linux.

```bash
scripts/up.sh                # constrói, sobe e carrega a seed
node scripts/avaliador.mjs   # confere o produto no ar
scripts/gates.sh             # tipos, lint e testes
scripts/down.sh              # derruba; --volumes apaga o banco
```

Não há chave de pagamento nem outra configuração a preencher.

O pagamento é simulado pelo final do cartão (16 dígitos): `0001` aprova e `0002` recusa em até 5 s; `0003` aprova e `0004` recusa em 30 a 40 s; outro final recusa.

## Endereços

| O quê | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`, rotas em `/api/partner`) | http://localhost:3000 |
| Saúde | http://localhost:3000/health |

A porta é 3000 no checkout principal. Num `git worktree`, ela é derivada do caminho e o `scripts/up.sh` imprime o endereço; `WEB_PORT=4000 scripts/up.sh` escolhe outra. No avaliador, use `WEB=... API=... node scripts/avaliador.mjs`.

## Credenciais de desenvolvimento

Contas criadas pela seed a cada subida, sem duplicar:

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador-a@catraca.dev` | `catraca-organizador-a` |
| Organizador B | `organizador-b@catraca.dev` | `catraca-organizador-b` |
| Participante | `participante@catraca.dev` | `catraca-participante` |

Chave de parceiro (cabeçalho `X-Api-Key`): `catraca-dev-partner-key`

Os valores são só para o ambiente local; as portas ficam presas a `127.0.0.1`.

## Mapa dos artefatos

| O quê | Onde |
|---|---|
| Porta de entrada dos agentes | `AGENTS.md` |
| PRD (features, grafo, waves, critérios) | `docs/PRD.md` |
| F01: base, contas, acesso e harness | `docs/features/F01-base/` |
| F02: eventos, vitrine e gestão | `docs/features/F02-eventos/` |
| F03: compra, vagas e gateway | `docs/features/F03-compra/` |
| F04: API de parceiros | `docs/features/F04-api/` |
| F05: check-in | `docs/features/F05-checkin/` |
| F06: cancelamento e estorno | `docs/features/F06-cancelamento/` |
| F07: painel | `docs/features/F07-painel/` |
| Estado do projeto | `docs/estado.json` |
| Decisões e pesquisa | `docs/adr/`, `docs/pesquisa/` |
| Produto, regras e processo | `PLANO.md`, `GLOSSARY.md`, `docs/aceite.md` |

Cada pasta de feature tem `spec.md`, `plano.md`, `contrato.md` e `avaliacoes/`.

### PRs da wave paralela (wave 4)

- F04, API de parceiros: https://github.com/fernandodof/mba-ia-desafio-catraca/pull/16
- F05, check-in: https://github.com/fernandodof/mba-ia-desafio-catraca/pull/17
- F06, cancelamento e estorno: https://github.com/fernandodof/mba-ia-desafio-catraca/pull/18

## Decisões

**Stack.** Node, TypeScript, Fastify, Postgres e HTML renderizado no servidor, em Docker Compose. Um serviço para produto e API: menos partes para subir e derrubar, e a máquina do avaliador só precisa de Docker e Node. Sem SPA nem ORM, porque nada exige e as regras de concorrência ficam em SQL explícito (`docs/adr/0001-stack.md`).

**R07, lotação sob concorrência.** Compra, edição e cancelamento abrem uma transação que trava a linha do evento (`SELECT ... FOR NO KEY UPDATE`) e só então contam os ingressos pendentes e confirmados, num comando separado. Em Read Committed, a contagem já enxerga quem passou antes. Provado com rajadas de 30 compras para 5 vagas (5×202 e 25×409), repetidas, e com o teste falhando quando a trava é removida (`docs/adr/0002-lotacao-com-trava-no-evento.md`, `docs/pesquisa/r07-lotacao.md`).

**Gateway assíncrono.** A compra grava o ingresso pendente com o horário da resposta e o resultado, e responde na hora. Um laço no servidor resolve os vencidos a cada 500 ms, sempre exigindo `status = 'pending'`: a pendência sobrevive a reinício, e resposta depois do cancelamento não faz nada (`docs/adr/0003-gateway-assincrono-no-banco.md`).

**Isolamento da avaliação.** Cada feature foi avaliada por um subagente novo do Claude Code, de contexto vazio, que não implementou, revisou nem corrigiu: recebeu só o contrato, o repositório e o commit a avaliar, exercitou os itens a partir de um clone limpo e commitou um relatório que nunca é editado.

**Isolamento de ambiente.** Cada checkout tem nome de projeto Compose, banco e porta próprios (`scripts/env.sh`), o que permitiu implementar a wave 4 em três worktrees ao mesmo tempo.
