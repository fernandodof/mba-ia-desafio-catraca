import type { FastifyInstance } from 'fastify';
import type { ManageSection } from '../model.js';

// Espaço da F06 (cancelamento) na página de gestão.
export const cancelSection: ManageSection = async () => null;

// Rotas da F06; já registrado em `src/app.ts`.
export async function cancelRoutes(_app: FastifyInstance) {}
