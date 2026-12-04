# Catraca

Venda de ingressos para eventos pequenos. Hoje: contas, entrada e saída, eventos (criar, editar e publicar), vitrine, compra com gateway simulado, "Meus ingressos", API de parceiros, página de gestão e o ambiente. Check-in, cancelamento e painel chegam nas próximas features (`docs/PRD.md`).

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

| Caminho | Conteúdo |
|---|---|
| `AGENTS.md` | Porta de entrada dos agentes: comandos, regras e mapa completo |
| `PLANO.md` | Produto, regras R01 a R13 e processo |
| `docs/PRD.md`, `GLOSSARY.md` | Features, waves, critérios e termos |
| `docs/features/` | Spec, plano, contrato e avaliações por feature |
| `docs/adr/`, `docs/pesquisa/` | Decisões e pesquisas |
| `docs/estado.json` | Andamento das features |

## Decisões

- **Stack:** Node, TypeScript, Fastify, Postgres e HTML no servidor, em Docker Compose (`docs/adr/0001-stack.md`).
- **Lotação sob concorrência:** trava na linha do evento (`docs/adr/0002-lotacao-com-trava-no-evento.md`).
- **Gateway assíncrono:** pendências no banco (`docs/adr/0003-gateway-assincrono-no-banco.md`).
- **Isolamento:** cada checkout tem nome de projeto Compose, banco e porta próprios (`scripts/env.sh`).
