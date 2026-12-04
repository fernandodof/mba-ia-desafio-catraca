# F06: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, de um clone limpo do commit (num worktree, use a porta impressa). Contas no `README.md`. Compras pela vitrine; estado por `psql`. Gateway no modo padrão.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Gestão de rascunho, publicado e cancelado; `POST` de cancelamento em rascunho | Botão só no publicado; 409 no rascunho, nada muda |
| K02 | Evento com ingresso confirmado, pendente (`0003`) e recusado (`0002`); cancelar; consultar na hora | Em até 10 s: `refunded`, `cancelled`, `declined` |
| K03 | Esperar passar o horário do gateway do pendente (45 s), com `0003` e `0004` | Continuam `cancelled` |
| K04 | Depois de cancelar: vitrine; compra por `POST`; editar; publicar; cancelar de novo | Fora da vitrine; 404; 409; 409; 409; banco inalterado |
| K05 | Vagas do evento cancelado (consulta de vagas da aplicação ou teste) | Zero disponíveis |
| K06 | Várias rodadas: dezenas de compras simultâneas ao cancelamento; e cancelamento no instante em que o gateway responde | Nunca sobra `pending` nem `confirmed` em evento cancelado; nenhum 5xx |
| K07 | `POST` de cancelamento como outro organizador, participante e visitante | 404 sem dado; 403; 303 para `/login`; evento intacto |
| K08 | "Meus ingressos" depois do cancelamento | `estornado` e `cancelado` |
| K09 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes; CI do commit | Passam |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F06-C1 | K01 |
| F06-C2 | K04 |
| F06-C3 | K02, K08 |
| F06-C4 | K03 |
| F06-C5 | K05 |
| F06-C6 | K06 |
| F06-C7 | K07 |
| X07 | K04 |
| X11 | K02, K03 |
| X20 | K07 |
