import { randomInt } from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db.js';

const INTERVAL_MS = 500;
// Folgados dentro das faixas (2 a 5 s e 30 a 40 s): a resolução tem intervalo.
const FAST_MS = [2_000, 4_000] as const;
const SLOW_MS = [31_000, 38_000] as const;

const byEnding: Record<string, { approves: boolean; range: readonly [number, number] }> = {
  '0001': { approves: true, range: FAST_MS },
  '0002': { approves: false, range: FAST_MS },
  '0003': { approves: true, range: SLOW_MS },
  '0004': { approves: false, range: SLOW_MS },
};

/** O que o gateway simulado vai responder a este cartão, e em quanto tempo. */
export function gatewayDecision(cardNumber: string, scale = config.gatewayDelayScale) {
  const { approves, range } = byEnding[cardNumber.slice(-4)] ?? {
    approves: false,
    range: FAST_MS,
  };
  return { approves, delayMs: randomInt(range[0], range[1] + 1) * scale };
}

/** Responde os pendentes vencidos. Só muda quem ainda está `pending` (ADR 0003). */
export async function resolveDueTickets(): Promise<void> {
  // `SKIP LOCKED` não espera trava: sem deadlock com o cancelamento.
  await pool.query(
    `WITH due AS (
       SELECT id FROM tickets WHERE status = 'pending' AND gateway_due_at <= now()
       ORDER BY id FOR UPDATE SKIP LOCKED
     )
     UPDATE tickets SET status = CASE WHEN gateway_approves THEN 'confirmed' ELSE 'declined' END
     FROM due WHERE tickets.id = due.id AND tickets.status = 'pending'`,
  );
}

/** O laço do servidor. Um ciclo só começa depois do anterior; erro é registrado e ele segue. */
export function startGateway(onError: (error: unknown) => void): void {
  const cycle = async () => {
    await resolveDueTickets().catch(onError);
    setTimeout(cycle, INTERVAL_MS);
  };
  void cycle();
}
