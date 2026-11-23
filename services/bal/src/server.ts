import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 4001);
const app = await buildApp({
  logger: true,
  overridesFile: process.env.BAL_OVERRIDES_FILE,
  internalToken: process.env.BAL_INTERNAL_TOKEN || undefined,
  apiKeys: (process.env.BAL_API_KEYS ?? '').split(',').filter(Boolean),
});
await app.listen({ port, host: '0.0.0.0' });
