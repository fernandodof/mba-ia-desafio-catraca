# AGENTS.md

Catraca: venda de ingressos para eventos pequenos, construída por agentes a partir de um brief. Responda e documente em português.

## Onde começar
1. `PLANO.md`: produto, regras R01–R13, stack, features, waves, processo e issues.
2. `docs/aceite.md`: critérios obrigatórios e fluxo do avaliador.
3. Issues do GitHub: faça **uma por vez**, na ordem do número. Exceção: 06, 07 e 08 são paralelas.

Ainda não há código, comando de subida nem gates. A issue 03 os cria; atualize este arquivo então.

## Processo
- Um subagente por etapa: implementar (`ponytail`), revisar (`ponytail-review`), corrigir, avaliar, abrir PR (`pr`).
- Quem implementou não avalia. Relatório de avaliação commitado nunca é editado: crie outro.
- Merge autorizado sem pedir quando todos os checks passam (gates, CI quando existir, relatório mais recente aprovando tudo). Merge commit, sem squash, rebase ou amend. Depois, siga para a próxima issue.
- Skills do `mattpocock-skills` marcadas "Você" no `PLANO.md` não são chamadas nem imitadas passo a passo: faça o trabalho direto (`PLANO.md`, seção 11).
- Não publique o texto do curso (`ENUNCIADO.md` fica fora do Git).

## Agent skills

### Issue tracker

Issues no GitHub, via `gh`. Ver `docs/agents/issue-tracker.md`.

### Domain docs

Contexto único: `GLOSSARY.md` e `docs/adr/`. Ver `docs/agents/domain.md`.
