import { buildApp } from './app.js';
import { config } from './config.js';

const app = await buildApp({ logger: true });
await app.listen({ host: '0.0.0.0', port: config.port });
