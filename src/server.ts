import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './migrate.js';
import { seed } from './seed.js';
import { startGateway } from './tickets/gateway.js';

await migrate();
await seed();
const app = await buildApp({ logger: true });
await app.listen({ host: '0.0.0.0', port: config.port });
startGateway((error) => app.log.error(error, 'falha ao resolver o gateway'));
