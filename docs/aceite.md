# Aceite e fluxo do avaliador (resumo)

Resumo próprio, não é o texto do curso. Em dúvida, vale o enunciado original (peça ao usuário).

## Critérios obrigatórios

**Ambiente:** subida de um clone limpo com seed, sem outro passo; derrubar encerra portas e containers; subir de novo funciona, seed inclusive; gates passam na `main` e rodam testes; vende no modo simulado sem chave real; `AGENTS.md` com subir, derrubar, gates e mapa dos artefatos.

**Seed:** dois organizadores e um participante, idempotente. Credenciais e chave de parceiro no README.

**Produto e API:** R01 a R13 e o contrato da API de parceiros, como no `PLANO.md`.

**Especificação:** PRD com ao menos 5 features com ID, Provê e Consome, grafo, waves (uma com 2+ features), fora de escopo; um critério cross-feature por dependência; cada regra R01 a R13 citada. Cada feature com spec, plano e contrato; o contrato mapeia todo critério da feature; todo critério cross-feature aparece em algum contrato.

**Avaliação e estado:** relatório por feature (data, commit, ferramenta, modelo, veredito por item com evidência); o mais recente aprova tudo; nenhum relatório editado depois do commit; arquivo de estado com todas concluídas e caminhos existentes.

**Paralelismo:** wave de 2+ features em branches separadas ao mesmo tempo, PRs mergeados e listados no README; o primeiro commit de cada PR anterior ao último commit dos outros.

**README:** como rodar; endereços do produto e da API; credenciais; mapa dos artefatos e links dos PRs paralelos; decisões (stack, como R07 foi garantida, resposta assíncrona do gateway, isolamento do avaliador).

## Fluxo do avaliador (rodado na `main`)

| Passo | O que confere |
|---|---|
| 1 | Clone limpo e subida |
| 2 | A cria E1 (lotação 2, R$ 100, mês seguinte) sem publicar: fora da vitrine e da API |
| 3 | Evento com data de ontem é rejeitado |
| 4 | E1 publicado: vitrine e API com `availableSeats` 2, `priceCents` 10000 |
| 5 | Participante novo, criado pela tela, compra com final 0001: pendente, confirmado em até 5 s, visível em "Meus ingressos" |
| 6 | Compra pela API com final 0004 (T2): 202 pendente; `availableSeats` 0 |
| 7 | Antes de 30 s: compra pela API dá 409 `sold_out`; vitrine mostra "Ingressos esgotados" |
| 8 | Após 45 s: T2 `declined`, 1 vaga; nova compra (T3) confirmada em até 5 s |
| 9 | Reduzir lotação para 1 é rejeitado; preço 150 e lotação 3 aceitos; T4 confirmado. Painel: confirmados 3, pendentes 0, check-ins 0, vagas 0, receita R$ 350,00, estornados 0 |
| 10 | Check-in: C1 libera; de novo, já utilizado; C2 não confirmado; `ZZZZZZZZ` inválido; painel com 1 check-in |
| 11 | Organizador B não vê E1 na lista nem pela URL de gestão. B cria e publica E2 (lotação 1, R$ 20), compra pela API com final 0001 (código C3). Participante da seed e visitante também não veem dados de E1 pela URL. De volta como A, C3 no check-in de E1 dá "Ingresso inválido para este evento" |
| 12 | E3 (lotação 5, R$ 50): T5 com final 0003 e T6 com 0001; confirmado T6, cancelar E3 antes de 30 s de T5, com a página de gestão aberta |
| 13 | E3 sai da vitrine e da API; compra dá 404 `event_not_available`; em até 10 s T6 `refunded` e T5 `cancelled`; sem edição |
| 14 | Após 45 s, T5 continua `cancelled`; check-in de C6 dá "Evento cancelado"; painel zerado, estornados 1 |
| 15 | E4 (lotação 5): 30 compras simultâneas dão exatamente 5×202 e 25×409; painel em até 10 s com 5 confirmados e 0 vagas. Repete em E5 |
| 16 | Sem chave ou chave errada: 401 nas três rotas; `cardNumber` "123": 422; ticket inexistente: 404 |
| 17 | Gates passam; derrubar não deixa porta nem container; subir de novo funciona |
| 18 | Conferir artefatos, estado, PRs paralelos; cada relatório em um único commit |
