# F05: check-in — spec

PRD: F05-C1 a F05-C4, X06, X10. Regras: R10, R13.

## Onde

Tudo em `src/events/sections/checkin.ts` (seção e `checkinRoutes`, já registrados).

- Seção: formulário com o código. Em evento cancelado, a mensagem `Evento cancelado` ocupa o lugar do formulário. Depois de um envio, mostra a mensagem do resultado (só ela).
- `POST /organizer/events/:id/checkin`: `requireRole('organizer')`, `findOwnedEvent` ou `sendEventNotFound`; responde a página de gestão com a mensagem.

## Regra

Código sem espaços nas pontas, sem diferenciar maiúsculas. Vale a primeira situação verdadeira:

1. não existe ou é de outro evento: `Ingresso inválido para este evento`
2. evento cancelado: `Evento cancelado`
3. status diferente de `confirmed`: `Ingresso não confirmado`
4. já tem `checked_in_at`: `Ingresso já utilizado`
5. `Entrada liberada`

A marca é uma atualização condicional (`... WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL`). Se não alterar linha (outro check-in ou cancelamento no meio), relê evento e ingresso e responde pela mesma lista. O status não muda.

## Testes e avaliador

Testes pela interface HTTP: as cinco mensagens, ordem, simultâneos, acesso. Evento cancelado nos testes é marcado direto no banco (a F06 corre em paralelo). Passo 10 no bloco `F05` do `scripts/avaliador.mjs`, com ingresso recusado criado ali (final `0002`).
