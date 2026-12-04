# Pesquisa: como garantir e provar a lotação (R07)

## Fontes

Documentação do PostgreSQL, lida em 2026-12-04:

- [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html), 13.3.2 (travas de linha) e 13.3.4 (deadlocks)
- [Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html), 13.2.1 (Read Committed) e 13.2.3 (Serializable)

## Achados

- Em Read Committed, cada comando tira um novo retrato. Quem espera um `SELECT ... FOR UPDATE` na linha do evento só continua depois do commit do anterior, e o `COUNT(*)` seguinte já enxerga os ingressos dele. A contagem precisa ser um comando separado, depois da trava.
- Isso só vale se **toda** operação que muda ocupação ou lotação travar a mesma linha primeiro.
- `FOR NO KEY UPDATE` conflita consigo mesma, então serializa as compras, e não bloqueia `FOR KEY SHARE`. Inferência, não lida nas páginas acima: o `INSERT` do ingresso pega `FOR KEY SHARE` no evento pela chave estrangeira, e a trava mais fraca evita esse conflito à toa.
- Serializable dispensa a trava, mas falha com SQLSTATE 40001 e exige repetir a transação. Numa rajada no mesmo evento, é o pior caso.

## Alternativas descartadas

- Contador de vagas no evento com `UPDATE ... WHERE ocupadas < lotação`: correto, mas duplica o que os ingressos já dizem e precisa ser mantido em recusa e cancelamento.
- Trava em memória no processo: some com mais de uma instância e não protege o banco.

## Como provar

Rajada de 30 compras simultâneas pela API para um evento de lotação 5: exatamente 5×202 e 25×409, e 5 ingressos no banco. Repetida várias vezes, em eventos novos, nos testes e no script do avaliador. Para confirmar que o teste detecta o defeito, rodá-lo uma vez sem a trava e ver falhar.
