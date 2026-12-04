# F03: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, de um clone limpo do commit, sem `GATEWAY_DELAY_SCALE`. Contas da seed no `README.md`. HTTP com `curl` e cookies; estado por `psql` no container `db`. Crie evento novo como organizador para cada cenário.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Participante criado em `/signup` compra com `4000000000000001`; olhar `/tickets` na hora e depois | 303 em menos de 1 s; `pendente` com código; `confirmado` em até 5 s |
| K02 | Cartões com 15, 17 dígitos, letras, vazio | 422; nenhum ingresso criado |
| K03 | Visitante e organizador fazem `POST` de compra; comprar rascunho, cancelado (marcado por `psql`) e inexistente | 303 para `/login`; 403; 404; nenhum ingresso |
| K04 | Compras com finais `0001`, `0002`, `0003`, `0004`, `9999`; medir quando o status muda | Resultados da tabela do gateway; rápidos em 2 a 5 s, lentos em 30 a 40 s |
| K05 | Evento de lotação 1: comprar com `0004`; tentar de novo; esperar a recusa; tentar | Pendente ocupa; 409 `Ingressos esgotados` e vitrine mostra a mensagem; após a recusa há vaga |
| K06 | Em 3 eventos novos de lotação 5, 30 `POST` de compra simultâneos (sessões de participante); contar no banco | Exatamente 5 sucessos (303) e 25 respostas 409; 5 ingressos; nenhum 5xx |
| K07 | Dois participantes compram; cada um abre `/tickets`; consultar códigos no banco | Cada um vê só os seus, com evento, status e código; códigos únicos |
| K08 | Com 2 vagas ocupadas, editar lotação para 1; para 2; para 3 | 422 e nada muda; aceitos |
| K09 | Comprar, mudar o preço, comprar de novo; consultar `price_paid_cents` | Cada ingresso com o preço do momento |
| K10 | Várias rodadas de compras simultâneas à redução de lotação | Nunca há mais ocupados que a lotação |
| K11 | Comprar com `0003`, `scripts/down.sh`, `scripts/up.sh`, esperar | O ingresso continua e fica `confirmado` |
| K12 | Marcar por `psql` um ingresso pendente como `cancelled` antes do vencimento; esperar passar | Continua `cancelled` |
| K13 | Rodar o teste de concorrência com a trava removida (cópia local, sem commitar) | O teste falha |
| K14 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes; CI do commit; banco sem número de cartão | Passam; nenhum número de cartão guardado |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F03-C1 | K01, K03 |
| F03-C2 | K02 |
| F03-C3 | K01, K04 |
| F03-C4 | K05 |
| F03-C5 | K05 |
| F03-C6 | K06, K13 |
| F03-C7 | K07 |
| F03-C8 | K08, K10 |
| F03-C9 | K11 |
| X02 | K01, K07 |
| X04 | K03, K08, K09 |

K12 antecipa a corrida de R11; K14 são os gates.
