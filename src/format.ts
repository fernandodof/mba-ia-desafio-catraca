// Datas em `-03:00` fixo: não há tratamento de fuso (PRD).
const OFFSET = '-03:00';
const OFFSET_MS = -3 * 60 * 60 * 1000;

/** ISO 8601 em `-03:00`, sem milissegundos: `2027-03-15T20:30:00-03:00`. */
export function formatIso(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().replace(/\.\d{3}Z$/, OFFSET);
}

/** Valor de um campo `datetime-local`: `2027-03-15T20:30`. */
export const toDateTimeInput = (date: Date) => formatIso(date).slice(0, 16);

/** Lê o valor de um `datetime-local` como `-03:00`; malformado ou impossível dá `null`. */
export function parseDateTimeInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${OFFSET}`);
  // `Date` aceita 30 de fevereiro virando março: só vale o que volta igual.
  if (Number.isNaN(date.getTime()) || toDateTimeInput(date) !== value) return null;
  return date;
}

/** `15/03/2027 às 20:30` */
export function formatDateTime(date: Date): string {
  const [year, month, day, time] = toDateTimeInput(date).split(/[-T]/);
  return `${day}/${month}/${year} às ${time}`;
}

const splitCents = (cents: number) =>
  [String(Math.floor(cents / 100)), String(cents % 100).padStart(2, '0')] as const;

/** `R$ 1.234,56` */
export function formatMoney(cents: number): string {
  const [reais, rest] = splitCents(cents);
  return `R$ ${reais.replace(/\B(?=(\d{3})+$)/g, '.')},${rest}`;
}

/** Valor do campo de preço, no formato que `parsePrice` aceita: `1234,56`. */
export const toPriceInput = (cents: number) => splitCents(cents).join(',');

/** `100`, `150,00` ou `99.90` em centavos, sem ponto flutuante; outro formato dá `null`. */
export function parsePrice(value: string): number | null {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
