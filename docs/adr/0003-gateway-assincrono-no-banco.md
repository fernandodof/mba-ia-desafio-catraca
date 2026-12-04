# 0003: Gateway simulado como pendências no banco

## Contexto

A compra responde sem esperar o gateway (R06), a resposta chega entre 2 e 40 s e o ambiente pode ser derrubado nesse intervalo. Resposta depois do cancelamento não pode mudar status (R11).

## Decisão

Na compra, o ingresso grava o horário da resposta e o resultado já decidido pelo final do cartão (o número não é guardado). Um laço no próprio serviço resolve as pendências vencidas. Toda mudança de status exige o status anterior (`... WHERE status = 'pending'`). O cancelamento muda os ingressos na mesma transação que cancela o evento, num único `UPDATE ... SET status = CASE ... WHERE status IN ('pending','confirmed')`: a aprovação do gateway não pega a trava do evento, e com dois comandos ela poderia entrar no meio e deixar um confirmado em evento cancelado.

## Consequências

Pendências sobrevivem a reinício. A resposta tardia não encontra ingresso pendente e não faz efeito. Os atrasos ficam folgados dentro das faixas, para o laço não estourar o limite, e são configuráveis nos testes; o padrão segue a tabela do gateway.
