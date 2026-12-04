# 0002: Lotação garantida por trava na linha do evento

## Contexto

R07 exige que vagas ocupadas nunca passem da lotação, mesmo com compras simultâneas. Ver `docs/pesquisa/r07-lotacao.md`.

## Decisão

Em Read Committed, compra, edição de lotação e cancelamento abrem uma transação que começa com `SELECT ... FOR NO KEY UPDATE` na linha do evento. Só depois contam os ingressos ocupantes e escrevem.

## Consequências

Compras do mesmo evento são serializadas; eventos diferentes não se afetam. Não há repetição de transação. Qualquer escrita nova que mude ocupação para cima, lotação ou cancelamento precisa pegar a mesma trava primeiro. Liberar vaga (recusa) não precisa dela.
