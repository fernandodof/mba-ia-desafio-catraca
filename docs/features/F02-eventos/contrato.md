# F02: contrato

## Pré-requisitos

Ambiente no ar por `scripts/up.sh`, a partir de um clone limpo do commit avaliado. Contas da seed no `README.md`. Verificação por HTTP (`curl` com cookies) e, para estados sem tela, por `psql` no container `db`.

## Itens

| Item | Como verificar | Esperado |
|---|---|---|
| K01 | Organizador A cria evento válido (preço `100` e outro com `99,90`) | Redireciona para a gestão; centavos exatos no banco |
| K02 | Criar e editar com: nome vazio, local vazio, lotação `0`, `-1`, `1.5`, `abc`; preço `0`, negativo, `1,999`, `abc`; data impossível; valores enormes | Todos rejeitados com 4xx (nunca 500); nada é gravado |
| K03 | Criar e editar com data de ontem | Rejeitados; evento inalterado |
| K04 | Criar evento; ver `/` sem login; publicar; ver de novo | Rascunho ausente; publicado presente com nome, início, local e preço |
| K05 | Abrir a URL de gestão; editar nome, preço e lotação; publicar duas vezes | URL própria por evento; mudanças aparecem na gestão e na vitrine; repetir não causa erro |
| K06 | Como B: listar; GET e POST (editar, publicar) na URL de evento de A; id inexistente | Lista sem o evento; 404 igual ao de id inexistente; nenhum dado do evento; nada muda |
| K07 | Repetir K06 como participante e visitante, incluindo criar evento | 403 e 303 para `/login`; nenhum dado; nada é criado ou alterado |
| K08 | Organizadores A e B entram, criam evento cada um | Cada lista mostra só o próprio |
| K09 | Marcar `cancelled_at` num publicado por `psql`; ver `/`; tentar editar e publicar | Sai da vitrine; 409; formulário e botão ausentes |
| K10 | Nome e local com `<script>` | Exibidos como texto na vitrine, lista e gestão |
| K11 | Ler o código | Uma só definição de "está à venda"; três seções vazias, uma por arquivo; edição trava a linha do evento |
| K12 | `scripts/gates.sh`; `node scripts/avaliador.mjs` duas vezes; CI do commit | Todos passam |

## Mapa dos critérios

| Critério do PRD | Itens |
|---|---|
| F02-C1 | K01, K02 |
| F02-C2 | K03 |
| F02-C3 | K04 |
| F02-C4 | K05 |
| F02-C5 | K06, K07, K08 |
| F02-C6 | K04, K09, K11 |
| F02-C7 | K05, K09 |
| X01 | K07, K08 |
