# Glossário

Termo do domínio, nome no código e o que evitar.

| Termo | Código | Significado | Evitar |
|---|---|---|---|
| Visitante | `visitor` | Quem navega sem login e vê a vitrine | anônimo, convidado |
| Participante | `participant` | Conta criada pelo produto; compra e vê os próprios ingressos | cliente, usuário (sozinho) |
| Organizador | `organizer` | Conta vinda da seed; opera os próprios eventos | admin |
| Parceiro | `partner` | Sistema externo que vende pela API, com chave | integrador |
| Evento | `event` | Nome, início, local, lotação e preço | show |
| Rascunho | `draft` | Evento ainda não publicado | inativo |
| Publicado | `published` | Evento publicado e não cancelado: está à venda | ativo |
| Cancelado (evento) | `cancelled` | Cancelamento irreversível de um evento publicado | excluído |
| Lotação | `capacity` | Máximo de vagas do evento | capacidade total |
| Vagas ocupadas | `occupiedSeats` | Ingressos pendentes mais confirmados | vendidos |
| Vagas disponíveis | `availableSeats` | Lotação menos ocupadas; zero em evento cancelado | estoque |
| Vitrine | `storefront` | Lista pública de eventos publicados | home, catálogo |
| Página de gestão | `manage` | URL própria do evento para o organizador | admin do evento |
| Ingresso | `ticket` | Resultado de uma compra; tem código, status e preço pago | pedido, reserva |
| Compra | `purchase` | Ato de adquirir um ingresso, pela vitrine ou pela API | checkout, venda |
| Código | `code` | Identificador único usado no check-in | senha, QR |
| Preço pago | `pricePaidCents` | Preço vigente no momento da compra | valor atual |
| Canal | `channel` | `storefront` ou `partner` | origem |
| Gateway | `gateway` | Pagamento externo, simulado | adquirente |
| Check-in | `checkedIn` | Entrada registrada; não é um status | usado (como status) |
| Painel | `dashboard` | Números do evento na página de gestão | relatório |

## Status do ingresso

| Rótulo | Valor | Quando |
|---|---|---|
| pendente | `pending` | Aguardando o gateway |
| confirmado | `confirmed` | Gateway aprovou |
| recusado | `declined` | Gateway recusou |
| cancelado | `cancelled` | Estava pendente quando o evento foi cancelado |
| estornado | `refunded` | Estava confirmado quando o evento foi cancelado |

Transições: `pending` → `confirmed`, `declined` ou `cancelled`; `confirmed` → `refunded`. Não há outras.
