import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { connect, runMigrations } from './db/index.js';
import { httpBal } from './lib/bal.js';
import { claudeEngine } from './ai/claude.js';
import { claudeAssistant } from './ai/assistant.js';

const config = loadConfig();
await runMigrations(config.databaseUrl);
const { db, close } = connect(config.databaseUrl);
const app = await buildApp({
  db,
  bal: httpBal(config.balUrl, config.balInternalToken),
  config,
  ai: config.anthropicApiKey ? claudeEngine({ apiKey: config.anthropicApiKey, model: config.aiModel }) : null,
  assistant: config.anthropicApiKey ? claudeAssistant({ apiKey: config.anthropicApiKey, model: config.aiModel }) : null,
  logger: true,
});
app.addHook('onClose', close);
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => void app.close().then(() => process.exit(0)));
await app.listen({ port: config.port, host: '0.0.0.0' });
