import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isEmail } from '../auth/routes.js';
import { config } from '../config.js';
import { formatIso } from '../format.js';
import { findTicketById, listOnSaleEvents } from '../tickets/model.js';
import { type PurchaseError, purchaseTicket } from '../tickets/purchase.js';

// Os resumos têm sempre o mesmo tamanho, como `timingSafeEqual` exige.
const digest = (value: string) => createHash('sha256').update(value).digest();
const keyDigest = digest(config.partnerApiKey);
const hasKey = (request: FastifyRequest) =>
  timingSafeEqual(digest(String(request.headers['x-api-key'] ?? '')), keyDigest);
const unauthorized = (reply: FastifyReply) => reply.code(401).send({ error: 'unauthorized' });

const refusals: Record<PurchaseError, { status: number; error: string }> = {
  invalid_card: { status: 422, error: 'invalid_request' },
  event_not_available: { status: 404, error: 'event_not_available' },
  sold_out: { status: 409, error: 'sold_out' },
};

/** Os campos da compra, se o corpo os traz como strings e o e-mail vale; o cartão é com a compra. */
function purchaseBody(body: unknown) {
  const { buyerEmail, cardNumber } = (body ?? {}) as Record<string, unknown>;
  if (typeof buyerEmail !== 'string' || !isEmail(buyerEmail)) return null;
  return typeof cardNumber === 'string' ? { buyerEmail, cardNumber } : null;
}

/** URL mal codificada não chega às rotas nem aos hooks: a chave e o 404 se repetem aqui. */
export function frameworkErrors(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  if (!request.url.startsWith('/api/partner/')) return reply.send(error);
  if (!hasKey(request)) return unauthorized(reply);
  const isTicket = request.url.startsWith('/api/partner/tickets/');
  return reply.code(404).send({ error: isTicket ? 'ticket_not_found' : 'event_not_available' });
}

/** API de parceiros (contrato fixo no `PLANO.md`); registre com o prefixo `/api/partner`. */
export async function partnerRoutes(app: FastifyInstance) {
  // `onRequest`: antes de o corpo ser lido.
  app.addHook('onRequest', async (request, reply) => {
    if (!hasKey(request)) return unauthorized(reply);
  });

  // Só JSON: qualquer outro tipo de conteúdo é corpo inválido.
  app.removeContentTypeParser(['application/x-www-form-urlencoded', 'text/plain']);
  // Corpo ilegível (JSON quebrado, tipo, tamanho) é corpo inválido; o 5xx sobe para o do app.
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    if ((error.statusCode ?? 500) >= 500) throw error;
    return reply.code(422).send({ error: 'invalid_request' });
  });

  app.get('/events', async () =>
    (await listOnSaleEvents()).map((event) => ({
      id: event.id,
      name: event.name,
      startsAt: formatIso(event.startsAt),
      priceCents: event.priceCents,
      availableSeats: event.availableSeats,
    })),
  );

  app.post<{ Params: { eventId: string } }>(
    '/events/:eventId/purchases',
    async (request, reply) => {
      const body = purchaseBody(request.body);
      if (!body) return reply.code(422).send({ error: 'invalid_request' });
      const result = await purchaseTicket({
        ...body,
        eventId: request.params.eventId,
        buyerId: null,
        channel: 'partner',
      });
      if ('error' in result) {
        const { status, error } = refusals[result.error];
        return reply.code(status).send({ error });
      }
      const { id: ticketId, code, status } = result.ticket;
      return reply.code(202).send({ ticketId, code, status });
    },
  );

  app.get<{ Params: { ticketId: string } }>('/tickets/:ticketId', async (request, reply) => {
    const ticket = await findTicketById(request.params.ticketId);
    if (!ticket) return reply.code(404).send({ error: 'ticket_not_found' });
    const { id: ticketId, code, eventId, status, checkedInAt } = ticket;
    return { ticketId, code, eventId, status, checkedIn: checkedInAt !== null };
  });
}
