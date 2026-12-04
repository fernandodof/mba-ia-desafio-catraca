# F05: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, de um clone limpo do commit (num worktree, use a porta impressa). Contas no `README.md`. Compras pela vitrine; cancelamento simulado com `UPDATE events SET cancelled_at = now()` por `psql`. Gateway no modo padrão.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Com ingresso confirmado, enviar o código na gestão; enviar de novo | `Entrada liberada`; `Ingresso já utilizado` |
| K02 | `checked_in_at` e status no banco depois de K01 | Marca preenchida e não alterada pela repetição; status `confirmed` |
| K03 | Código pendente (cartão `0004`) e recusado (`0002`, após resposta) | `Ingresso não confirmado`; sem marca |
| K04 | `ZZZZZZZZ`, vazio, código de outro evento (do mesmo e de outro organizador), `%00` | `Ingresso inválido para este evento`; nunca 500; nada marcado |
| K05 | Evento marcado cancelado: abrir a gestão; enviar código válido por `POST`; código de outro evento | `Evento cancelado` no lugar do campo; `Evento cancelado`; inválido; sem marca |
| K06 | 20 envios simultâneos do mesmo código, em 3 ingressos | Exatamente uma `Entrada liberada` por ingresso |
| K07 | `POST` de check-in como outro organizador, participante e visitante | 404 sem dado do evento; 403; 303 para `/login`; nada marcado |
| K08 | Código em minúsculas e com espaços | Mesmo resultado do código exato |
| K09 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes; CI do commit | Passam |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F05-C1 | K01, K03, K04, K05, K08 |
| F05-C2 | K02 |
| F05-C3 | K06 |
| F05-C4 | K07 |
| X06 | K05, K07 |
| X10 | K01, K03, K04 |
| X19 | K07 |
