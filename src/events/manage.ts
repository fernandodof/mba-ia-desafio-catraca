import type { FastifyReply } from 'fastify';
import { formatDateTime, formatMoney } from '../format.js';
import { html, sendPage } from '../html.js';
import { type EventForm, formOf, MAX_NAME, MAX_VENUE } from './input.js';
import { type EventRecord, eventStatus, type ManageContext, statusLabels } from './model.js';
import { cancelSection } from './sections/cancel.js';
import { checkinSection } from './sections/checkin.js';
import { dashboardSection } from './sections/dashboard.js';

/** Formulário de criação e de edição; `form` é o que aparece nos campos. */
export function eventForm(action: string, form: EventForm, submit: string) {
  return html`<form method="post" action="${action}">
    <p><label>Nome <input name="name" value="${form.name}" maxlength="${MAX_NAME}" required></label></p>
    <p><label>Início (horário de Brasília) <input type="datetime-local" name="startsAt" value="${form.startsAt}" required></label></p>
    <p><label>Local <input name="venue" value="${form.venue}" maxlength="${MAX_VENUE}" required></label></p>
    <p><label>Lotação <input name="capacity" value="${form.capacity}" inputmode="numeric" required></label></p>
    <p><label>Preço em reais <input name="price" value="${form.price}" inputmode="decimal" required></label></p>
    <button>${submit}</button>
  </form>`;
}

/** Evento alheio e inexistente respondem igual: não se revela que existe (R13). */
export function sendEventNotFound(reply: FastifyReply) {
  return sendPage(reply.code(404), 'Evento não encontrado', html`<p>Esse evento não existe.</p>`);
}

/**
 * Responde com a página de gestão. Quem chama já conferiu o dono (`findOwnedEvent`) e define o
 * status antes (`reply.code`). `error` aparece no topo; `form` repõe o que foi digitado.
 */
export async function sendManagePage(
  reply: FastifyReply,
  event: EventRecord,
  { error, form, ...context }: ManageContext & { error?: string; form?: EventForm } = {},
) {
  const status = eventStatus(event);
  const url = `/organizer/events/${event.id}`;
  // Dentro da função: as seções importam este módulo, e no topo o ciclo quebraria a carga.
  const sections = [dashboardSection, checkinSection, cancelSection];
  const slots = await Promise.all(sections.map((section) => section(event, context)));

  return sendPage(
    reply,
    event.name,
    html`<p><a href="/organizer">Seus eventos</a></p>
      ${error && html`<p role="alert">${error}</p>`}
      <dl>
        <dt>Situação</dt><dd>${statusLabels[status]}</dd>
        <dt>Início</dt><dd>${formatDateTime(event.startsAt)}</dd>
        <dt>Local</dt><dd>${event.venue}</dd>
        <dt>Lotação</dt><dd>${event.capacity}</dd>
        <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
      </dl>
      ${
        status === 'draft' &&
        html`<form method="post" action="${url}/publish"><button>Publicar</button></form>`
      }
      ${
        status !== 'cancelled' &&
        html`<h2>Editar</h2>
          ${eventForm(url, form ?? formOf(event), 'Salvar')}`
      }
      ${slots}`,
  );
}
