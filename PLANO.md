# Plano: Catraca, do brief ao produto em modo agente

Status: aprovado. Andamento na seção 12.

Este arquivo e `docs/aceite.md` resumem o enunciado com palavras próprias. O texto do curso não é publicado: se quiser tê-lo à mão, o usuário o salva como `ENUNCIADO.md`, que o `.gitignore` deixa fora do Git.

## 1. O que entregar

Repositório público no GitHub, tudo na `main`, com:

- o produto funcionando e subindo com um comando;
- PRD com features, dependências, waves e critérios, inclusive os que atravessam features;
- spec, plano e contrato de cada feature;
- relatórios de avaliação, feitos por um agente que não implementou;
- arquivo de estado do projeto;
- harness: subir, derrubar, gates, seed e `AGENTS.md`;
- pelo menos uma wave em paralelo, integrada por PRs;
- README: como rodar, endereços, credenciais, mapa dos artefatos (com os links dos PRs paralelos) e decisões.

Esforço de referência do curso: 8 a 12 horas.

Restrição: a máquina do avaliador tem só Linux ou macOS, Docker, Git e Node LTS.

## 2. Produto

Venda de ingressos para eventos pequenos. Papéis: visitante (vê a vitrine), participante (cria conta com nome, e-mail e senha, entra, sai, compra, vê os ingressos), organizador (vem da seed) e parceiro (API com chave).

Status do ingresso (rótulo na tela / valor na API): pendente `pending`, confirmado `confirmed`, recusado `declined`, cancelado `cancelled`, estornado `refunded`. Check-in não é status: é o campo `checkedIn`.

### Regras

| ID | Resumo |
|---|---|
| R01 | Evento tem nome, início, local, lotação (inteiro, mínimo 1) e preço (> 0). Início no futuro, ao criar e ao editar. |
| R02 | Nasce rascunho. Só publicado e não cancelado aparece na vitrine e na API e aceita compra. |
| R03 | Lotação nunca abaixo das vagas ocupadas. Preço novo só vale para compras seguintes. |
| R04 | Cada evento tem página de gestão com URL própria: editar, publicar, cancelar, check-in e painel. |
| R05 | Ocupadas = pendentes + confirmados. Disponíveis = lotação - ocupadas; em cancelado, zero. |
| R06 | Um ingresso por compra, pela vitrine ou pela API. Nasce pendente, ocupa vaga e responde sem esperar o gateway. |
| R07 | Sem vaga, recusa: "Ingressos esgotados" na vitrine, `sold_out` na API. Nunca passa da lotação, nem com compras simultâneas. |
| R08 | Gateway aprova: confirmado. Recusa: recusado e a vaga é liberada. |
| R09 | Código único por ingresso. "Meus ingressos" mostra evento, status e código. |
| R10 | Check-in por código, primeira situação verdadeira: "Ingresso inválido para este evento" (não existe ou é de outro), "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada". Em evento cancelado, "Evento cancelado" pode aparecer no lugar do campo. |
| R11 | Cancelar evento publicado é irreversível: sai da vitrine e da API, não vende, não edita, não republica. Em até 10 s, confirmados viram estornados e pendentes cancelados. Resposta tardia do gateway não muda nada. |
| R12 | Painel: confirmados (inclui os com check-in), pendentes, check-ins, vagas disponíveis, receita (soma do preço pago pelos confirmados, o vigente na compra) e estornados. |
| R13 | Organizador só vê e opera os próprios eventos, inclusive por URL direta. Participante e visitante não entram na área de organizador. |

### Gateway simulado (modo padrão)

Cartão de 16 dígitos; fora disso, a compra é rejeitada antes de criar o ingresso.

| Final | Resultado | Atraso |
|---|---|---|
| 0001 | aprova | 2 a 5 s |
| 0002 | recusa | 2 a 5 s |
| 0003 | aprova | 30 a 40 s |
| 0004 | recusa | 30 a 40 s |
| outro | recusa | 2 a 5 s |

### API de parceiros (contrato fixo)

Toda rota exige `X-Api-Key`; sem ela ou errada: `401 {"error":"unauthorized"}`. IDs são strings.

- `GET /api/partner/events` → 200, lista de `{id, name, startsAt, priceCents, availableSeats}`, só publicados e não cancelados. `startsAt` é ISO 8601 com offset (ex.: `2026-12-05T21:00:00-03:00`); `priceCents` e `availableSeats` são inteiros.
- `POST /api/partner/events/{eventId}/purchases` com `{buyerEmail, cardNumber}` → 202 `{ticketId, code, status:"pending"}`. Erros, nesta ordem depois da chave: 422 `invalid_request` (campo faltando, e-mail mal formado, cartão sem 16 dígitos), 404 `event_not_available` (inexistente, rascunho ou cancelado), 409 `sold_out`.
- `GET /api/partner/tickets/{ticketId}` (de qualquer canal) → 200 `{ticketId, code, eventId, status, checkedIn}`; 404 `ticket_not_found`.

Compra por API não se liga a conta de participante, mas conta em lotação, painel, check-in e cancelamento.

### Fora de escopo

Deploy, gateway real, e-mail, app mobile, qualidade visual, cadastro de organizador, mais de um ingresso por compra, assentos, cancelamento pelo participante, tempo real, fuso horário.

## 3. Decisões técnicas (aprovadas)

| Tema | Decisão | Motivo |
|---|---|---|
| Stack | Node + TypeScript, Postgres, HTML renderizado no servidor, tudo em Docker Compose | Menos partes; nada exige SPA |
| Lotação (R07) | Transação que trava a linha do evento, conta as vagas e insere | A mesma trava serve para R03 e R11 |
| Gateway | Pendências no banco com horário de resposta; um processo as resolve | Sobrevive a derrubar e subir |
| Corrida gateway x cancelamento | Toda mudança de status exige o status anterior (`WHERE status = 'pending'`) | Resposta tardia não faz efeito |
| Cancelamento | Muda os ingressos na mesma transação | Cumpre os 10 s sem fila |
| Preço | Gravado no ingresso na compra | R03 e R12 |
| Check-in | Atualização condicional | Dois check-ins simultâneos liberam um só |
| Testes | Atraso do gateway configurável; o padrão segue a tabela | Os cartões lentos levam mais de 30 s |

## 4. Features, dependências e waves

| Wave | ID | Feature | Regras | Provê | Consome |
|---|---|---|---|---|---|
| 1 | F01 | Base, contas, acesso e harness | R13 | sessão, papéis, banco, seed, comandos, gates | - |
| 2 | F02 | Eventos, vitrine e página de gestão | R01-R04, R13 | modelo de evento, regra de visibilidade, página de gestão com espaços para painel, check-in e cancelamento | F01 |
| 3 | F03 | Compra, vagas, gateway e "Meus ingressos" | R05-R09 | modelo de ingresso (status, código, preço pago, canal, check-in), serviço de compra, vagas | F01, F02 |
| 4 | F04 | API de parceiros | R02, R06, R07 | API do contrato fixo | F02, F03 |
| 4 | F05 | Check-in | R10 | marca de check-in | F02, F03 |
| 4 | F06 | Cancelamento e estorno | R11 | evento cancelado, status `cancelled` e `refunded` | F02, F03 |
| 5 | F07 | Painel | R12 | números do evento | F03, F04, F05, F06 |

```mermaid
graph LR
  F01 --> F02 --> F03
  F01 --> F03
  F02 --> F04 & F05 & F06
  F03 --> F04 & F05 & F06
  F03 & F04 & F05 & F06 --> F07
```

A wave 4 é a paralela. Antes dela, F02 e F03 fixam o modelo de dados e os espaços da página de gestão, para reduzir conflito.

O PRD exige pelo menos um critério cross-feature por seta do grafo. Exemplos que o fluxo do avaliador cobra:

- F06 → F03: gateway que responde depois do cancelamento não muda o status.
- F06 → F04: evento cancelado sai da listagem e a compra responde `event_not_available`.
- F04 → F07: compra pela API entra nos números do painel.
- F05 → F07: check-in aumenta o contador sem mudar confirmados.
- F02 → F03: mudar o preço não altera a receita já vendida; reduzir a lotação abaixo das ocupadas falha.

## 5. Skills (mattpocock-skills 1.3.1, `ponytail` e `ponytail-review`)

"Você" = a skill tem `disable-model-invocation`: só roda quando você digita o comando. "Agente" = pode ser chamada por mim ou por um subagente.

| Momento | Skill | Quem chama | Uso aqui |
|---|---|---|---|
| Uma vez | `setup-matt-pocock-skills` | Você | Tracker no GitHub, `GLOSSARY.md`, `docs/adr/`. Mandar escrever no `AGENTS.md`, com o `CLAUDE.md` só apontando para ele. |
| Planejamento | `grill-with-docs` | Você (ou `grilling` + `domain-modeling` pelo agente) | Fechar este plano, o glossário e os ADRs (stack, trava, gateway). |
| Pesquisa | `research`, `prototype` | Agente | Como garantir e provar R07. |
| Spec | `to-spec` | Você | Uma por feature, salva também em `docs/features/Fxx/spec.md`. |
| Plano | `to-tickets` | Você | Etapas e bloqueios de cada feature, resumidos em `plano.md`. |
| Implementação | `ponytail` | Agente | Sempre ativa ao escrever, corrigir ou refatorar: a menor mudança que resolve tudo. |
| Implementação | `implement` + `tdd` | Você + agente | Testar pela interface HTTP. |
| Revisão | `ponytail-review` | Agente | Subagente próprio, antes da avaliação. Não a substitui. |
| PR | `pr` | Agente | Corpo de cada PR. |
| Falhas | `diagnosing-bugs` | Agente | Corridas e falhas intermitentes. |
| Fim de wave | `retro`, `handoff` | Você | Melhorar o harness; passar contexto entre sessões. |
| Documentos | `writing-for-agents` | Agente | `AGENTS.md`. |

`ponytail` e `ponytail-review` são skills do usuário, fora do `mattpocock-skills`, e eu posso chamá-las.

Não usar:

- `code-review`: a revisão é a `ponytail-review`. Como o `implement` chama `code-review` no fim, trocar nesse passo.
- `implement-spec`: junta tudo num único branch de integração, e o desafio exige um branch e um PR por feature na wave paralela.
- `git-guardrails-claude-code`: bloqueia `git push`, de que o fluxo precisa.

Não há skill para PRD com Provê/Consome, para contrato nem para avaliação. Esses três têm formato próprio (seção 6). O `to-spec` não gera o PRD: o grafo, as waves e os critérios cross-feature são escritos à parte.

## 6. Artefatos e processo

```text
ENUNCIADO.md
AGENTS.md               (CLAUDE.md aponta para ele)
docs/
  PRD.md
  estado.json           status e último relatório de cada feature
  adr/
  features/F01-.../
    spec.md
    plano.md
    contrato.md
    avaliacoes/AAAA-MM-DD-NN.md
```

Ciclo de cada feature, com um subagente por etapa:

1. Spec, plano e contrato, commitados antes do código.
2. Implementação com `ponytail` e `tdd`.
3. Revisão com `ponytail-review`.
4. Correção dos apontamentos, com `ponytail`.
5. Avaliação por um subagente novo, sem o contexto dos anteriores, que só recebe o contrato e o repositório.
6. Item reprovado volta para correção e ganha um **novo** relatório.
7. Atualizar `estado.json` e abrir o PR (`pr`).

Regras:

- Contrato: pré-requisitos de ambiente, itens verificáveis por comando ou efeito observável e o mapa de cada critério do PRD para pelo menos um item.
- Relatório: data, commit avaliado, ferramenta e modelo, veredito por item com evidência. **Nunca é editado depois do commit.**
- Wave paralela: um worktree por feature, com portas e banco próprios; o primeiro commit de cada PR é anterior ao último commit dos outros. Os PRs abrem cedo, como rascunho.
- Merge commit, sem squash, para o histórico continuar legível.

## 7. Início: repositório e issues

Primeiros passos, antes de qualquer código:

1. Criar o repositório local e o repositório **público** no GitHub (`mba-ia-desafio-catraca`), com `main` como branch padrão.
2. Primeiro commit: este plano, `docs/aceite.md`, `.gitignore`, `AGENTS.md` inicial e `CLAUDE.md` apontando para ele.
3. Rodar `setup-matt-pocock-skills` (você digita), escolhendo GitHub Issues.
4. Criar as issues abaixo, em ordem de dependência, com o número no título e os bloqueios no corpo.
5. Fazer **uma issue por vez**. A próxima só começa depois do merge da anterior.

| Issue | Entrega | Bloqueada por |
|---|---|---|
| 01 | Repositório e configuração das skills | - |
| 02 | PRD: features, Provê/Consome, grafo, waves, critérios (R01 a R13 e cross-feature), fora de escopo; glossário e ADRs | 01 |
| 03 | F01: base, contas, acesso e harness (subir, derrubar, gates, seed, portas por worktree); início do script do avaliador | 02 |
| 04 | F02: eventos, vitrine e página de gestão | 03 |
| 05 | F03: compra, vagas, gateway e "Meus ingressos" | 04 |
| 06 | F04: API de parceiros (paralela) | 05 |
| 07 | F05: check-in (paralela) | 05 |
| 08 | F06: cancelamento e estorno (paralela) | 05 |
| 09 | F07: painel | 06, 07, 08 |
| 10 | Fluxo completo do avaliador na `main` (clone limpo, macOS e Linux), README e estado final | 09 |

Cada issue de feature (03 a 09) inclui o ciclo inteiro da seção 6. A 02 termina com a sua aprovação do PRD, e ele pode ajustar a divisão das issues 03 a 09.

**Exceção obrigatória ao "uma por vez":** o desafio exige uma wave em paralelo. As issues 06, 07 e 08 são feitas ao mesmo tempo, cada uma no seu worktree, branch e PR.

## 8. Verificação

- Um script reproduz o fluxo público de 18 passos do avaliador. Nasce na wave 1 e cresce a cada wave.
- A rajada de 30 compras para 5 vagas (passo 15) roda várias vezes, em eventos novos: exatamente 5 respostas 202 e 25 respostas 409.
- Testar em Linux desde a wave 1.
- Depois do último merge, o fluxo inteiro na `main`, a partir de um clone limpo.

## 9. Aprendizados do Balcão

- Linux ficou sem teste até o fim: testar cedo.
- Os gates cresceram muito: aqui a nota está no produto. Gates = tipos, lint e testes.
- Isolar portas e banco por worktree antes da wave paralela.
- No Chrome automatizado, a aba trava depois do login (provável aviso de senha): continuar numa aba nova.
- Rodadas pesadas em paralelo já derrubaram processo por falta de memória.

## 10. Riscos

| Risco | Mitigação |
|---|---|
| Passar da lotação sob concorrência | Trava no banco + rajada repetida |
| Resposta tardia do gateway ressuscitar ingresso | Atualização condicional + teste com atraso |
| Conflitos na wave paralela | Modelo e espaços fixados antes |
| Relatório verde com fluxo quebrado | Fluxo completo na `main`, não só os contratos |
| Estado desatualizado | Atualizar no mesmo PR da feature |

## 11. Decisões do usuário

- Stack da seção 3 aprovada.
- Repositório público `fernandodof/mba-ia-desafio-catraca`, clonado em `~/workspace/mba-ia-desafio-catraca`.
- Issues no GitHub, feitas uma por vez (exceto a wave paralela), cada uma com o seu PR.
- Autonomia (2026-12-04): o agente faz o merge quando todos os checks passam e segue para a próxima issue. Vale sobre as menções a "o usuário pede o merge" neste plano e nas issues.
- Skills marcadas "Você" na seção 5 ficam substituídas: configuração do tracker escrita à mão; `grilling` + `domain-modeling` no lugar de `grill-with-docs`; spec e plano escritos direto; `tdd` + `ponytail` no lugar de `implement`; `retro` e `handoff` ficam de fora.
- O PRD é aprovado pelo agente depois da conferência de um subagente separado contra `docs/aceite.md`.

## 12. Andamento

Feito (2026-12-04):

- Plano, `docs/aceite.md`, `AGENTS.md`, `CLAUDE.md` e `.gitignore`.
- Repositório público criado: https://github.com/fernandodof/mba-ia-desafio-catraca
- Issues 01 a 10 criadas, com o número do GitHub igual ao do plano (01 = #1): https://github.com/fernandodof/mba-ia-desafio-catraca/issues

- Issue #1: tracker e documentos de domínio configurados em `docs/agents/`, sem rótulos de triagem (a `triage` não é usada).

Ainda não há PRD, código, comandos nem gates.

### Para o agente que continuar

1. Siga a seção 11 sobre autonomia.
2. Issue #2: o PRD. A divisão da seção 4 é o ponto de partida.
3. `ponytail` e `ponytail-review` estão em `~/.claude/skills/`, nesta máquina.
4. O texto do curso não está no repositório. `docs/aceite.md` e a seção 2 são um resumo; em dúvida sobre uma regra, pedir ao usuário o enunciado original em vez de supor.
