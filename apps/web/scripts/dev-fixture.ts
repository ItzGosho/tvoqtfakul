/** Local verification only: real API and bal applications with ephemeral PostgreSQL. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { buildApp as buildBal } from '../../../services/bal/src/app.js';
import { buildApp } from '../../../services/api/src/app.js';
import { testConfig } from '../../../services/api/src/config.js';
import { migrationsFolder, schema, type Db } from '../../../services/api/src/db/index.js';
import { seed } from '../../../services/api/src/db/seed.js';
const temporary = mkdtempSync(join(tmpdir(), 'tvoqtfakul-web-qa-'));
const pg = new PGlite();
const db = drizzle(pg, { schema }) as unknown as Db;
await migrate(drizzle(pg), { migrationsFolder });
await seed(db, 'Tvoqtfakul-Demo-2026');
const config = testConfig({
  aiInterviewsPerDay: 100,
  webOrigin: process.env.TVOQTFAKUL_WEB_ORIGIN ?? 'http://localhost:5173',
});
const balApp = await buildBal({
  internalToken: config.balInternalToken,
  overridesFile: join(temporary, 'overrides.json'),
  rateLimitMax: 100000,
});
const app = await buildApp({
  db,
  config,
  rateLimitMax: 100000,
  bal: {
    async call(method, path, body, internal = false) {
      const res = await balApp.inject({
        method,
        url: path,
        payload: body as object | undefined,
        headers: internal ? { 'x-internal-token': config.balInternalToken } : {},
      });
      return { status: res.statusCode, body: res.body ? res.json() : null };
    },
  },
});
const balAddress = await balApp.listen({ port: Number(process.env.TVOQTFAKUL_BAL_PORT ?? 4001), host: '127.0.0.1' });
const apiAddress = await app.listen({ port: Number(process.env.TVOQTFAKUL_API_PORT ?? 4000), host: '127.0.0.1' });
console.log(`Ephemeral QA backend: API ${apiAddress}, bal ${balAddress}.`);
process.send?.({ apiPort: Number(new URL(apiAddress).port), balPort: Number(new URL(balAddress).port) });
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await app.close();
  await balApp.close();
  await pg.close();
  rmSync(temporary, { recursive: true, force: true });
  process.exit(0);
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
