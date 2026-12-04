# F07: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, de um clone limpo do commit, gateway no modo padrão. Contas e chave no `README.md`. Eventos pela área do organizador, compras pela vitrine e por `curl` na API.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Gestão de evento novo | Painel com os seis rótulos: 0, 0, 0, lotação, `R$ 0,00`, 0 |
| K02 | Comprar na vitrine com `0001` e `0004`; olhar antes e depois das respostas | Pendentes, Confirmados, Vagas e Receita acompanham; a recusa libera a vaga |
| K03 | Comprar pela API | Entra nos mesmos números |
| K04 | Comprar a R$ 100, mudar o preço para R$ 150 e a lotação, comprar de novo | Receita R$ 250,00; Vagas reflete a nova lotação |
| K05 | Fazer check-in (um ingresso da API) | Check-ins sobe; Confirmados e Receita não mudam; a API passa a mostrar `checkedIn: true` |
| K06 | Cancelar evento com confirmados (um com check-in) e pendente; esperar o gateway | Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, `R$ 0,00`, Estornados = número de confirmados |
| K07 | Depois de K06: listagem e compra pela API; consulta dos ingressos | Fora da listagem; 404 `event_not_available`; `refunded` e `cancelled` |
| K08 | Depois de cancelar pela tela: gestão e check-in | `Evento cancelado` (mensagem ou no lugar do campo) |
| K09 | Gestão como outro organizador, participante e visitante | 404, 403, 303; nenhum número do painel |
| K10 | Rajada de 30 compras para 5 vagas pela API, em 2 eventos | 5×202 e 25×409; em até 10 s Confirmados 5 e Vagas 0 |
| K11 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes, conferindo se cobre os passos de `docs/aceite.md`; CI do commit | Passam; passos 2 a 16 cobertos |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F07-C1 | K01, K02, K06 |
| F07-C2 | K04 |
| F07-C3 | K01, K06 |
| F07-C4 | K09 |
| X08 | K01, K04 |
| X12 | K02 |
| X13 | K03, K10 |
| X14 | K05 |
| X15 | K06 |
| X16 | K07 |
| X17 | K05 |
| X18 | K08 |
| X21 | K09 |
