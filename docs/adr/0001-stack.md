# 0001: Node, TypeScript, Postgres e HTML no servidor

## Contexto

A máquina do avaliador tem só Linux ou macOS, Docker, Git e Node LTS. Nenhum critério avalia design nem exige atualização em tempo real.

## Decisão

Um serviço Node + TypeScript (Fastify, driver `pg`, sem ORM) que renderiza HTML no servidor e expõe a API de parceiros, com Postgres, tudo em Docker Compose.

## Consequências

Um processo e uma origem para produto e API: menos partes para subir e derrubar. Sem SPA nem build de front. As regras de concorrência ficam em SQL explícito.
