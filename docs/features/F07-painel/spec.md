# F07: painel — spec

PRD: F07-C1 a F07-C4, X08 e X12 a X18. Regras: R12, R03, R05, R13.

## Onde

Seção `src/events/sections/dashboard.ts`. Não há rota nova: o painel aparece na página de gestão, que já exige o dono.

## Números

Título `Painel`, com os rótulos exatos:

| Rótulo | Definição |
|---|---|
| Confirmados | ingressos `confirmed`, com ou sem check-in |
| Pendentes | ingressos `pending` |
| Check-ins | `confirmed` com `checked_in_at` |
| Vagas disponíveis | R05, pela definição única de `src/tickets/model.ts`; zero em evento cancelado |
| Receita | soma de `price_paid_cents` dos `confirmed`, como `R$ 1.234,56` |
| Estornados | ingressos `refunded` |

Todos saem de **um único comando SQL**, para não misturar momentos diferentes enquanto o gateway responde. Sem cache e sem tempo real: recarregar basta.

## Integração

A F07 é a primeira depois da wave 4: os passos do `scripts/avaliador.mjs` passam a cobrir o fluxo inteiro de `docs/aceite.md`, inclusive os números do painel (passos 9, 10, 14, 15) e o que cruza API, check-in e cancelamento (X16 a X18; passos 11, 13 e 14). `README.md` deixa de falar em funcionalidade futura.
