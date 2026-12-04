# F02: eventos, vitrine e página de gestão — spec

PRD: F02-C1 a F02-C7 e X01. Base: F01. Regras: R01 a R04 e R13.

## Modelo

`migrations/002_eventos.sql`: `events(id 'evt_…', organizer_id → users, name, starts_at timestamptz, venue, capacity int >= 1, price_cents int > 0, published_at, cancelled_at, created_at)`. Cancelado exige publicado. A marca `cancelled_at` já existe aqui; quem a preenche é a F06.

Situação: rascunho (`published_at` nulo), publicado, cancelado. **Está à venda** = publicado e não cancelado: uma única definição (função e trecho SQL), usada por vitrine, compra e API.

## Entrada e formatos

- Início: campo `datetime-local`, interpretado em `-03:00` fixo. Data impossível ou malformada é rejeitada; precisa ser futura ao criar e ao editar.
- Preço em reais, com vírgula ou ponto e até 2 casas (`100`, `150,00`, `99.90`), convertido para centavos sem ponto flutuante. Maior que zero.
- Lotação: inteiro decimal >= 1. Lotação e preço têm teto que cabe em `int`.
- Nome e local obrigatórios (sem contar espaços), com tamanho máximo.
- Formatadores compartilhados: `R$ 1.234,56`, data legível em `-03:00` e ISO 8601 com `-03:00` (a F04 usa).

## Rotas

| Rota | Quem | Efeito |
|---|---|---|
| `GET /` | todos | vitrine: eventos à venda, com nome, início, local e preço (substitui `src/home.ts`) |
| `GET /organizer` | organizador | lista só os próprios eventos, com a situação |
| `GET /organizer/events/new`, `POST /organizer/events` | organizador | cria rascunho e redireciona para a gestão |
| `GET /organizer/events/:id` | dono | página de gestão (a URL própria de R04) |
| `POST /organizer/events/:id` | dono | edita |
| `POST /organizer/events/:id/publish` | dono | publica; repetir não muda nada |

- Evento alheio ou inexistente: 404 idêntico nos dois casos, em leitura e escrita. Visitante: 303 para `/login`; participante: 403. Nenhuma resposta dessas traz dado do evento.
- Erro de validação: 422, na própria página, com o que foi digitado.
- Evento cancelado: editar e publicar são recusados (409), e a página não mostra o formulário de edição nem o botão de publicar.
- Edição e publicação numa transação que começa travando o evento (`SELECT ... FOR NO KEY UPDATE`, ADR 0002). A F03 acrescenta nela a checagem de lotação contra vagas ocupadas.

## Espaços da página de gestão

A página é montada por uma função única, que outras rotas também chamam para responder com ela. Três arquivos, um por feature futura, cada um exportando uma seção `async (event, context) => Html | null` que hoje devolve `null`:

- `src/events/sections/dashboard.ts` (F07)
- `src/events/sections/checkin.ts` (F05); o contexto leva a mensagem do check-in
- `src/events/sections/cancel.ts` (F06)

F05, F06 e F07 só editam o próprio arquivo; os plugins de rotas de F05 e F06 (`checkinRoutes`, `cancelRoutes`) já nascem registrados. A busca "evento deste dono" é um helper exportado, para essas rotas reutilizarem.

## Avaliador

`scripts/avaliador.mjs` ganha: A cria rascunho fora da vitrine; data de ontem rejeitada; publicar mostra na vitrine; B, participante e visitante não veem o evento pela lista nem pela URL.
