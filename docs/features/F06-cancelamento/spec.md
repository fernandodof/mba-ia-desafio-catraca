# F06: cancelamento e estorno — spec

PRD: F06-C1 a F06-C7, X07, X11. ADRs 0002 e 0003. Regras: R05, R11, R13.

## Onde

Tudo em `src/events/sections/cancel.ts` (seção e `cancelRoutes`, já registrados).

- Seção: botão `Cancelar evento` só em evento publicado, com aviso de que é irreversível.
- `POST /organizer/events/:id/cancel`: `requireRole('organizer')`, evento do dono ou 404. Rascunho: 409. Já cancelado: 409, sem mudar nada. Sucesso: 303 para a gestão.

## Transação

1. `findOwnedEvent(..., lock: true)`: a mesma trava da compra e da edição.
2. `cancelled_at = now()`.
3. Um único `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END WHERE event_id = $1 AND status IN ('pending','confirmed')`.

Um comando só: a aprovação do gateway não pega a trava do evento, e com dois comandos ela poderia entrar no meio. A resposta tardia não faz efeito porque o gateway exige `status = 'pending'`. Nada lento dentro da trava. O efeito é imediato, dentro dos 10 s de R11. Recusados e a marca de check-in não mudam.

Vitrine, compra, edição, publicação e vagas já respeitam `cancelled_at` (F02 e F03): aqui se verifica, não se duplica.

## Testes e avaliador

Testes pela interface HTTP, incluindo compra e resolução do gateway simultâneas ao cancelamento, repetidas. Passos 12 a 14 no bloco `F06` do `scripts/avaliador.mjs`, no que não depende da API nem do check-in (compras pela vitrine; a espera de 45 s é real).
