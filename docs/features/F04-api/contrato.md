# F04: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, de um clone limpo do commit (num worktree, use a porta impressa). Chave e contas no `README.md`. Eventos criados pela área do organizador; chamadas com `curl`.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | As três rotas sem `X-Api-Key`, com chave errada, vazia e com prefixo da certa; também com corpo inválido | 401 `{"error":"unauthorized"}` sempre |
| K02 | Com a chave do README, `GET /api/partner/events` com um rascunho, um publicado e um cancelado (`cancelled_at` por `psql`) | 200; só o publicado; campos `id,name,startsAt,priceCents,availableSeats` e nenhum outro; ISO com offset; inteiros; `availableSeats` conforme ocupação |
| K03 | Compra válida; medir o tempo; conferir no banco | 202 com `ticketId,code,status:"pending"` em menos de 1 s; `buyer_id` nulo, canal `partner` |
| K04 | Corpo vazio, JSON quebrado, `text/plain`, array, campo faltando, número no lugar de string, e-mail mal formado, byte nulo, cartão com 15/17 dígitos e `"123"` | 422 `invalid_request`; nada criado; nunca 500 |
| K05 | Corpo inválido em evento inexistente; corpo válido em inexistente, rascunho, cancelado; em esgotado | 422; 404 `event_not_available`; 409 `sold_out`; nada criado |
| K06 | `GET /api/partner/tickets/{id}` de compra da API e da vitrine; inexistente | Campos do contrato; `checkedIn` falso, e verdadeiro com `checked_in_at` por `psql`; 404 `ticket_not_found` |
| K07 | Lotação 1: comprar pela vitrine e depois pela API; em outro, pela API e depois pela vitrine | O segundo canal recusa (409 / `Ingressos esgotados`) |
| K08 | Em 3 eventos novos de lotação 5, 30 compras simultâneas (`seq 30 \| xargs -P 30`) | Exatamente 5×202 e 25×409 |
| K09 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes; CI do commit | Passam |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F04-C1 | K01 |
| F04-C2 | K02 |
| F04-C3 | K03 |
| F04-C4 | K04, K05 |
| F04-C5 | K08 |
| F04-C6 | K06 |
| X03 | K01, K02 |
| X05 | K02, K05 |
| X09 | K06, K07 |
