# PRD: Catraca

Venda de ingressos para eventos pequenos. Termos em `GLOSSARY.md`, decisões em `docs/adr/`, regras R01 a R13, gateway simulado e contrato fixo da API em `PLANO.md` seção 2.

Papéis: visitante, participante, organizador (vem da seed) e parceiro (API com chave).

## Features

| ID | Feature | Regras | Wave | Provê | Consome |
|---|---|---|---|---|---|
| F01 | Base, contas, acesso e harness | R13 | 1 | banco com migrações, sessão, papéis, guarda de área por papel, seed, chave de parceiro configurada, comandos de subir, derrubar e gates | nada |
| F02 | Eventos, vitrine e página de gestão | R01, R02, R03, R04, R13 | 2 | modelo de evento (com marcas de publicação e cancelamento), regra "está à venda", guarda de dono, vitrine, página de gestão com um espaço para cada uma: painel, check-in, cancelamento | F01: banco, sessão, papéis, guarda de área, seed |
| F03 | Compra, vagas, gateway e "Meus ingressos" | R03, R05, R06, R07, R08, R09 | 3 | modelo de ingresso (status, código, preço pago, canal, check-in), serviço de compra com trava, cálculo de vagas (zero em evento com marca de cancelamento), gateway, "Meus ingressos" | F01: sessão de participante, banco. F02: evento, regra "está à venda", vitrine |
| F04 | API de parceiros | R02, R05, R06, R07 | 4 | as três rotas do contrato fixo | F01: chave de parceiro, banco. F02: regra "está à venda". F03: serviço de compra, vagas, ingresso |
| F05 | Check-in | R10, R13 | 4 | registro do check-in, mensagens de R10 | F01: sessão, guarda de área por papel. F02: guarda de dono, espaço de check-in, marca de cancelamento. F03: ingresso, código, status |
| F06 | Cancelamento e estorno | R05, R11, R13 | 4 | evento cancelado; ingressos `cancelled` e `refunded` | F01: sessão, guarda de área por papel. F02: guarda de dono, espaço de cancelamento, marca de cancelamento. F03: ingresso, status, trava, gateway, cálculo de vagas |
| F07 | Painel | R12, R03, R05, R13 | 5 | os seis números do evento | F01: sessão, guarda de área por papel. F02: guarda de dono, espaço de painel. F03: ingresso, preço pago, vagas. F04: compras pela API. F05: registro do check-in. F06: estornados e evento cancelado |

## Dependências e waves

```mermaid
graph LR
  F01 --> F02 & F03 & F04 & F05 & F06 & F07
  F02 --> F03 & F04 & F05 & F06 & F07
  F03 --> F04 & F05 & F06 & F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

| Wave | Features | Execução |
|---|---|---|
| 1 | F01 | sozinha |
| 2 | F02 | sozinha |
| 3 | F03 | sozinha |
| 4 | **F04, F05, F06** | **em paralelo**, uma branch, worktree e PR por feature |
| 5 | F07 | sozinha |

F02 e F03 fixam antes da wave 4 o modelo de dados (incluindo a marca de cancelamento do evento e a de check-in do ingresso) e os espaços da página de gestão.

## Critérios de aceite por feature

### F01: base, contas, acesso e harness

- F01-C1: de um clone limpo, um único comando sobe o produto, com a seed carregada e sem chave de pagamento real.
- F01-C2: um comando derruba tudo que a subida iniciou: nenhuma porta responde e nenhum container do projeto fica rodando. Subir de novo funciona, e as credenciais da seed continuam valendo.
- F01-C3: um comando roda os gates (tipos, lint e testes automatizados) e passa.
- F01-C4: a seed cria dois organizadores e um participante e pode rodar de novo sem erro.
- F01-C5: o visitante cria uma conta de participante com nome, e-mail e senha, entra e sai.
- F01-C6 (R13): participante e visitante não acessam a área de organizador, nem por URL direta.
- F01-C7: dois worktrees sobem ao mesmo tempo, com portas e bancos próprios.
- F01-C8: o ambiente funciona em macOS e Linux.
- F01-C9: o `AGENTS.md` traz subir, derrubar, gates, regras do projeto e o mapa dos artefatos; o `CLAUDE.md` aponta para ele. O README traz endereços, credenciais e chave de parceiro.

### F02: eventos, vitrine e página de gestão

- F02-C1 (R01): o organizador cria e edita evento com nome, início, local, lotação inteira ≥ 1 e preço > 0; valores fora disso são rejeitados ao criar e ao editar.
- F02-C2 (R01): início no passado é rejeitado ao criar e ao editar.
- F02-C3 (R02): o evento nasce rascunho e fica fora da vitrine; publicado, aparece. A vitrine abre sem login.
- F02-C4 (R04): cada evento tem página de gestão com URL própria, onde se edita e publica.
- F02-C5 (R13): o organizador só lista os próprios eventos; a URL de gestão de outro, aberta por organizador, participante ou visitante, não exibe nenhum dado do evento nem aceita ações.
- F02-C6 (R02): a regra "está à venda" exclui rascunho e cancelado.
- F02-C7 (R03): preço e lotação são editáveis enquanto o evento não é cancelado.

### F03: compra, vagas, gateway e "Meus ingressos"

- F03-C1 (R06): o participante compra um ingresso por vez pela vitrine; nasce `pending`, ocupa vaga e a resposta não espera o gateway. Visitante e organizador não compram, nem por requisição direta.
- F03-C2 (R06): cartão sem 16 dígitos é rejeitado e não cria ingresso.
- F03-C3 (R08): o gateway segue a tabela de finais e atrasos no modo padrão; com 0001 o ingresso está confirmado em até 5 s.
- F03-C4 (R05, R08): pendentes e confirmados ocupam vaga; a recusa libera.
- F03-C5 (R07): sem vaga, a vitrine exibe "Ingressos esgotados" e nenhum ingresso é criado.
- F03-C6 (R07): 30 compras simultâneas para 5 vagas criam exatamente 5 ingressos, em rodadas repetidas.
- F03-C7 (R09): cada ingresso tem código único; "Meus ingressos" mostra evento, status e código só dos ingressos do próprio participante.
- F03-C8 (R03): lotação abaixo das vagas ocupadas é rejeitada, inclusive com compras simultâneas à edição.
- F03-C9: pendências do gateway sobrevivem a derrubar e subir.

### F04: API de parceiros

- F04-C1: sem `X-Api-Key` ou com chave errada, as três rotas respondem 401 `unauthorized`.
- F04-C2 (R02, R05): `GET /api/partner/events` lista só eventos à venda, com os campos, tipos e formato de data do contrato e `availableSeats` de R05.
- F04-C3 (R06): a compra responde 202 com `ticketId`, `code` e `status: "pending"`, sem esperar o gateway, e não se liga a conta de participante.
- F04-C4: depois da chave, a ordem dos erros é 422 `invalid_request` (campo faltando, e-mail mal formado, cartão sem 16 dígitos), 404 `event_not_available` (inexistente, rascunho ou cancelado), 409 `sold_out`; nenhum erro cria ingresso.
- F04-C5 (R07): 30 compras simultâneas para 5 vagas dão exatamente 5×202 e 25×409, em ao menos duas rodadas com eventos novos.
- F04-C6: `GET /api/partner/tickets/{ticketId}` devolve ingresso de qualquer canal com os campos do contrato; inexistente dá 404 `ticket_not_found`.

### F05: check-in

- F05-C1 (R10): a página de gestão recebe um código e exibe a mensagem exata da primeira situação verdadeira: "Ingresso inválido para este evento", "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada".
- F05-C2 (R10): "Entrada liberada" marca o check-in sem mudar o status.
- F05-C3: dois check-ins simultâneos do mesmo código liberam um só.
- F05-C4 (R13): só o dono do evento faz check-in.

### F06: cancelamento e estorno

- F06-C1 (R11): o organizador cancela um evento publicado; rascunho não é cancelável.
- F06-C2 (R11): evento cancelado sai da vitrine, não vende, não pode ser editado nem republicado, nem por requisição direta.
- F06-C3 (R11): em até 10 s, confirmados viram `refunded` e pendentes `cancelled`; recusados não mudam.
- F06-C4 (R11): resposta do gateway depois do cancelamento não muda status.
- F06-C5 (R05): evento cancelado tem zero vagas disponíveis.
- F06-C6 (R07, R11): compra ou resposta do gateway simultânea ao cancelamento nunca deixa ingresso `pending` ou `confirmed` em evento cancelado.
- F06-C7 (R13): só o dono cancela.

### F07: painel

- F07-C1 (R12): a página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados, com as definições de R12.
- F07-C2 (R12, R03): a receita soma o preço pago pelos confirmados, com o preço vigente em cada compra.
- F07-C3 (R05, R12): Vagas disponíveis segue R05, zero em evento cancelado.
- F07-C4 (R13): os números só aparecem para o dono.

## Critérios cross-feature

Um por seta do grafo, mais os de integração entre features da wave 4. A coluna "Contrato" diz onde o critério é verificado.

| ID | Seta | Critério | Contrato |
|---|---|---|---|
| X01 | F01 → F02 | O organizador da seed entra e cria evento; participante e visitante são barrados nas rotas de eventos do organizador (R13) | F02 |
| X02 | F01 → F03 | Conta criada pela tela compra, e o ingresso aparece só nos "Meus ingressos" dela (R09) | F03 |
| X03 | F01 → F04 | A chave de parceiro documentada no README autentica na API subida pelo comando de subida | F04 |
| X04 | F02 → F03 | Rascunho não aceita compra; mudar o preço não altera o preço pago de ingressos já comprados; reduzir a lotação abaixo das ocupadas falha (R02, R03) | F03 |
| X05 | F02 → F04 | Rascunho fica fora da listagem e a compra dá 404 `event_not_available`; publicado aparece com `priceCents` e `availableSeats` corretos (R02) | F04 |
| X06 | F02 → F05 | O check-in funciona na página de gestão, só para o dono; em evento com marca de cancelamento, a resposta é "Evento cancelado" (R10, R13) | F05 |
| X07 | F02 → F06 | Cancelar pela página de gestão tira o evento da vitrine e bloqueia edição e publicação (R11) | F06 |
| X08 | F02 → F07 | O painel aparece na página de gestão e reflete mudança de lotação (R04, R12) | F07 |
| X09 | F03 → F04 | Compra pela API ocupa a mesma vaga da vitrine: esgotado por um canal, o outro recusa; a consulta devolve ingresso comprado na vitrine (R06, R07) | F04 |
| X10 | F03 → F05 | O código gerado na compra libera a entrada depois da confirmação; pendente e recusado dão "Ingresso não confirmado"; código de outro evento é inválido (R09, R10) | F05 |
| X11 | F03 → F06 | Cancelar com um confirmado e um pendente resulta em `refunded` e `cancelled`; passado o horário do gateway, nada muda (R08, R11) | F06 |
| X12 | F03 → F07 | Compra, confirmação e recusa na vitrine movem confirmados, pendentes, vagas e receita (R12) | F07 |
| X13 | F04 → F07 | Compra pela API entra nos mesmos números do painel; depois da rajada de 30 compras para 5 vagas, em até 10 s o painel mostra 5 confirmados e 0 vagas (R07, R12) | F07 |
| X14 | F05 → F07 | Check-in aumenta Check-ins sem mudar Confirmados nem Receita (R12) | F07 |
| X15 | F06 → F07 | Depois do cancelamento: confirmados, pendentes, check-ins, vagas e receita zerados; estornados contados (R11, R12) | F07 |
| X16 | integração F06 + F04 | Evento cancelado sai da listagem da API, a compra dá 404 `event_not_available`, e a consulta mostra `refunded` ou `cancelled` | F07 |
| X17 | integração F05 + F04 | Check-in de ingresso comprado pela API libera a entrada, e a consulta passa a ter `checkedIn: true` | F07 |
| X18 | integração F05 + F06 | Depois de cancelar pela página de gestão, o check-in dá "Evento cancelado" ou a mensagem ocupa o lugar do campo | F07 |
| X19 | F01 → F05 | Só quem tem sessão de organizador, e é dono, faz check-in; participante e visitante são barrados (R13) | F05 |
| X20 | F01 → F06 | Só quem tem sessão de organizador, e é dono, cancela; participante e visitante são barrados (R13) | F06 |
| X21 | F01 → F07 | Os números do painel só aparecem na sessão do organizador dono (R13) | F07 |

F07 é a primeira feature depois da integração da wave 4, por isso o contrato dela verifica X16 a X18. O fluxo completo do avaliador (`docs/aceite.md`) é rodado na `main` depois do último merge.

## Fora de escopo

Deploy e ambientes além do local; gateway real; e-mail e notificações; app mobile; qualidade visual; cadastro de organizador; mais de um ingresso por compra; mapa de assentos; cancelamento ou transferência pelo participante; atualização em tempo real; fuso horário (usa-se `-03:00` fixo).

## Suposições

- Evento publicado cujo início já passou continua visível: o brief não pede o contrário.
- Abrir a gestão de um evento alheio responde como se ele não existisse.
