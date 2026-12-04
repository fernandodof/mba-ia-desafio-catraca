import type { FastifyInstance } from 'fastify';
import type { ManageSection } from '../model.js';

// Espaço da F05 (check-in) na página de gestão.
export const checkinSection: ManageSection = async () => null;

// Rotas da F05; já registrado em `src/app.ts`.
export async function checkinRoutes(_app: FastifyInstance) {}
