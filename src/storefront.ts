import type { FastifyInstance, FastifyReply } from 'fastify';
import type { User } from './auth/session.js';
import { formatDateTime, formatMoney } from './format.js';
import { html, sendPage } from './html.js';
import { listOnSaleEvents } from './tickets/model.js';

/** O que cada um vê no lugar da compra: o organizador não compra. */
function purchaseBox(event: { id: string; availableSeats: number }, user: User | null) {
  if (event.availableSeats === 0) return html`<p>Ingressos esgotados</p>`;
  if (!user) return html`<p><a href="/login">Entre para comprar</a></p>`;
  if (user.role !== 'participant') return null;
  return html`<form method="post" action="/events/${event.id}/purchase">
    <label>Número do cartão <input name="cardNumber" inputmode="numeric" autocomplete="cc-number" required></label>
    <button>Comprar</button>
  </form>`;
}

/** A vitrine; `error` é a recusa de uma compra, com o status já definido (`reply.code`). */
export async function sendStorefront(reply: FastifyReply, error?: string) {
  const events = await listOnSaleEvents();
  return sendPage(
    reply,
    'Eventos à venda',
    html`${error && html`<p role="alert">${error}</p>`}
      ${events.length === 0 && html`<p>Nenhum evento à venda no momento.</p>`}
      ${events.map(
        (event) => html`<article>
          <h2>${event.name}</h2>
          <p>${formatDateTime(event.startsAt)} · ${event.venue}</p>
          <p>${formatMoney(event.priceCents)}</p>
          ${purchaseBox(event, reply.request.user)}
        </article>`,
      )}`,
  );
}

export async function storefrontRoutes(app: FastifyInstance) {
  app.get('/', (_request, reply) => sendStorefront(reply));
}
