import { parseDateTimeInput, parsePrice, toDateTimeInput, toPriceInput } from '../format.js';
import { formField } from '../html.js';
import type { EventRecord } from './model.js';

export const MAX_NAME = 100;
export const MAX_VENUE = 200;
const MAX_INT = 2_147_483_647; // `int` do Postgres

/** Os campos do formulário, como o organizador digitou. */
export type EventForm = {
  name: string;
  startsAt: string;
  venue: string;
  capacity: string;
  price: string;
};

export type EventInput = {
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
};

export const emptyForm: EventForm = { name: '', startsAt: '', venue: '', capacity: '', price: '' };

export const readForm = (body: unknown): EventForm => ({
  name: formField(body, 'name'),
  startsAt: formField(body, 'startsAt'),
  venue: formField(body, 'venue'),
  capacity: formField(body, 'capacity'),
  price: formField(body, 'price'),
});

export const formOf = (event: EventRecord): EventForm => ({
  name: event.name,
  startsAt: toDateTimeInput(event.startsAt),
  venue: event.venue,
  capacity: String(event.capacity),
  price: toPriceInput(event.priceCents),
});

/** Valida R01, na criação e na edição. `error` é a mensagem para a tela. */
export function parseEvent(form: EventForm): { value: EventInput } | { error: string } {
  const name = form.name.trim();
  if (!name || name.length > MAX_NAME) {
    return { error: `Informe um nome de até ${MAX_NAME} caracteres.` };
  }
  const startsAt = parseDateTimeInput(form.startsAt);
  if (!startsAt) return { error: 'Informe uma data e hora de início válidas.' };
  if (startsAt.getTime() <= Date.now()) return { error: 'O início precisa ser no futuro.' };
  const venue = form.venue.trim();
  if (!venue || venue.length > MAX_VENUE) {
    return { error: `Informe um local de até ${MAX_VENUE} caracteres.` };
  }
  const capacityText = form.capacity.trim();
  const capacity = /^\d+$/.test(capacityText) ? Number(capacityText) : 0;
  if (capacity < 1 || capacity > MAX_INT) {
    return { error: `A lotação precisa ser um número inteiro de 1 a ${MAX_INT}.` };
  }
  const priceCents = parsePrice(form.price.trim());
  if (!priceCents || priceCents > MAX_INT) {
    return {
      error: 'Informe um preço maior que zero, com até 2 casas e sem separador de milhar.',
    };
  }
  return { value: { name, startsAt, venue, capacity, priceCents } };
}
