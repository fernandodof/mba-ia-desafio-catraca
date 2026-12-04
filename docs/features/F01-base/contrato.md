# F01: contrato

## Pré-requisitos

Docker com Compose, Git, Bash, Node LTS, porta 3000 livre. Avaliar a partir de um clone limpo do commit avaliado. Credenciais da seed e chave de parceiro: `README.md`.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Em clone limpo, `scripts/up.sh` | Sai com 0; `GET http://localhost:3000/health` responde 200; nenhum outro passo necessário; nenhuma chave real exigida |
| K02 | Entrar em `/login` com cada conta do README | Os dois organizadores chegam à área do organizador; o participante entra |
| K03 | `scripts/up.sh` de novo, com o ambiente no ar; contar contas no banco | Sai com 0; continuam 2 organizadores e 1 participante da seed, sem duplicar |
| K04 | `scripts/down.sh`; `docker ps`; `curl` na porta | Nenhum container do projeto rodando; a porta não responde |
| K05 | `scripts/up.sh` depois de K04 | Sobe sem erro; credenciais da seed valem |
| K06 | `scripts/gates.sh` | Sai com 0, tendo rodado `tsc`, lint e testes automatizados; não deixa container nem porta |
| K07 | Introduzir um erro de tipo (sem commitar) e rodar `scripts/gates.sh` | Sai com código diferente de zero |
| K08 | Criar conta em `/signup` (nome, e-mail, senha), sair, entrar de novo; repetir o e-mail; enviar `role=organizer` no cadastro | Fluxo funciona; e-mail repetido é rejeitado; a conta é sempre participante; depois de sair, o cookie antigo não vale |
| K09 | `GET /organizer` sem sessão e como participante (cookie por `curl`) | Redireciona para `/login`; 403. Sem conteúdo da área em nenhum dos dois |
| K10 | Criar um `git worktree`, rodar `scripts/up.sh` nele com o principal no ar | Os dois respondem em portas diferentes; conta criada num não existe no outro; derrubar um não afeta o outro |
| K11 | `gh run list` / `gh run view` do commit avaliado | O workflow de CI passou no Ubuntu. Local: K01 a K06 em macOS |
| K12 | Ler `AGENTS.md`, `CLAUDE.md`, `README.md` | Comandos de subir, derrubar e gates, regras e mapa dos artefatos; `CLAUDE.md` aponta para o `AGENTS.md`; README com endereços, credenciais e chave de parceiro |
| K13 | `node scripts/avaliador.mjs` com o ambiente no ar, duas vezes | Sai com 0 nas duas |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F01-C1 | K01 |
| F01-C2 | K04, K05 |
| F01-C3 | K06, K07 |
| F01-C4 | K02, K03 |
| F01-C5 | K08 |
| F01-C6 | K09 |
| F01-C7 | K10 |
| F01-C8 | K11 |
| F01-C9 | K12 |

K13 verifica o script do avaliador pedido pela issue #3.
