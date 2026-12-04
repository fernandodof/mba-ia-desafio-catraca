# Issues: GitHub

Issues e specs vivem nas issues do GitHub; use `gh` (o repositório sai do `git remote`).

- Ler: `gh issue view <n> --comments`
- Listar: `gh issue list --state open`
- Comentar: `gh issue comment <n> --body "..."`
- Fechar: `gh issue close <n> --comment "..."`, ou `Closes #<n>` no corpo do PR
- Bloqueios: seção "Bloqueada por" no corpo da issue

"Publicar no tracker" é criar uma issue; "buscar o ticket" é lê-la.

PRs externos não são porta de pedidos (PRs as a request surface: no).
