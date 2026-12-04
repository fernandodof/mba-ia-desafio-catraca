# F03: compra, vagas, gateway e "Meus ingressos" — spec

PRD: F03-C1 a F03-C9, X02 e X04. ADRs 0002 e 0003; `docs/pesquisa/r07-lotacao.md`. Regras: R03, R05 a R09.

## Modelo

`migrations/003_ingressos.sql`: `tickets(id 'tkt_…', event_id → events, buyer_id → users nulo, buyer_email, channel 'storefront'|'partner', code único, status com os cinco valores do glossário, price_paid_cents > 0, gateway_due_at, gateway_approves, checked_in_at nulo, created_at)`. `checked_in_at` fica para a F05 preencher. O número do cartão não é guardado. Código: 8 caracteres aleatórios (maiúsculas e dígitos); colisão gera outro.

## Interface que as próximas features consomem

Em `src/tickets/`:

- `purchaseTicket({ eventId, buyerId, buyerEmail, cardNumber, channel })`: devolve o ingresso ou o motivo `invalid_card` | `event_not_available` | `sold_out`. É o **único** caminho de compra (vitrine agora, API na F04). Transação: trava o evento (`FOR NO KEY UPDATE`), confere "está à venda", conta os ocupantes num comando separado, insere.
- Vagas (R05): ocupadas = `pending` + `confirmed`; disponíveis = lotação − ocupadas, nunca negativo, **zero em evento cancelado**. Uma única definição, usada para um evento e para a lista de eventos à venda com `availableSeats`.
- Buscar ingresso por id e por código; rótulos dos status.

## Gateway

- Final `0001` aprova, `0002` recusa (2 a 5 s); `0003` aprova, `0004` recusa (30 a 40 s); outro final recusa (2 a 5 s). O atraso sorteado fica folgado dentro da faixa (2 a 4 s e 31 a 38 s), porque a resolução tem intervalo.
- `GATEWAY_DELAY_SCALE` (padrão 1) multiplica o atraso, só para testes. O `compose.yaml` do produto não a define.
- Um laço no processo do servidor (não nos testes, que chamam a resolução direto), a cada 500 ms, num único comando: resolve os `pending` vencidos, selecionando-os com `ORDER BY id FOR UPDATE SKIP LOCKED` (nunca espera trava, então não entra em deadlock com o cancelamento da F06) e exigindo `status = 'pending'`. Erro é registrado e o laço continua; um ciclo não começa antes do anterior terminar.

## Telas

- Vitrine: cada evento mostra, sem vaga, `Ingressos esgotados` no lugar da compra; com vaga, o participante vê o formulário com o número do cartão, o visitante um link para entrar, o organizador nada.
- `POST /events/:id/purchase` (participante): sucesso 303 para `/tickets`; sem vaga 409 com `Ingressos esgotados`; cartão fora de 16 dígitos 422 sem criar ingresso; evento fora de venda 404. Visitante 303 para `/login`; organizador 403.
- `GET /tickets` ("Meus ingressos", link no topo para participante): evento, status em português e código, só dos próprios.
- Edição de evento (R03): recusa com 422, já sob a trava, lotação menor que as vagas ocupadas.

## Testes e avaliador

- Testes pela interface HTTP, incluindo 30 compras simultâneas para 5 vagas, repetidas em eventos novos. Confirmar uma vez que o teste falha sem a trava.
- Helpers de teste para criar evento publicado e comprar, em `test/helpers.ts`: F04, F05 e F06 usam em paralelo.
- `scripts/avaliador.mjs`: participante novo compra com `0001` pela vitrine, vê pendente e depois confirmado com código em até 5 s; preço e lotação (passo 9 no que a vitrine permite); esgotado exibe a mensagem.
