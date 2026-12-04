# F04: API de parceiros — spec

PRD: F04-C1 a F04-C6, X03, X05, X09. Contrato fixo em `PLANO.md` seção 2. Regras: R02, R05, R06, R07.

## Módulo

`src/api/routes.ts`, plugin registrado em `src/app.ts`, com as três rotas sob `/api/partner`. Nenhuma regra nova: usa `listOnSaleEvents`, `purchaseTicket` (canal `partner`, `buyerId` nulo), `findTicketById`, `formatIso`, `isEmail`.

## Chave

`X-Api-Key` conferida contra `config.partnerApiKey` em `onRequest`, antes de o corpo ser lido, em comparação de tempo constante. Ausente ou errada: 401 `{"error":"unauthorized"}`, mesmo com corpo inválido ou evento inexistente.

## Erros

Depois da chave, na ordem: 422 `invalid_request` (corpo ausente, que não é JSON válido, que não é objeto, campo faltando ou de outro tipo, e-mail mal formado ou com byte nulo, `cardNumber` que não seja string de 16 dígitos), 404 `event_not_available`, 409 `sold_out`. Erro de leitura do corpo (JSON malformado, tipo de conteúdo, tamanho) também vira 422 `invalid_request`, por um tratador do próprio plugin; 5xx continua `{"error":"internal_error"}`. Ticket inexistente: 404 `ticket_not_found`. Id absurdo (byte nulo, muito longo) responde o 404 da rota, nunca 500.

## Respostas

Exatamente os campos do contrato. `startsAt` em ISO 8601 com `-03:00`; `priceCents` e `availableSeats` inteiros; compra 202 com `status: "pending"`; `checkedIn` booleano a partir de `checked_in_at`.

## Testes e avaliador

Testes pela interface HTTP, com rajada de 30 compras para 5 vagas. Passos 6 a 8, 15 e 16 no bloco `F04` do `scripts/avaliador.mjs`, com `KEY` e `API`; ao fim do passo 8, E1 tem 2 vagas ocupadas.
