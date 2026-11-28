import { eq } from 'drizzle-orm';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp as buildBal } from '../../bal/src/app.js';
import { buildApp } from '../src/app.js';
import { testConfig, type Config } from '../src/config.js';
import { featureFlags } from '../src/db/schema.js';
import type { AssistantEngine } from '../src/ai/assistant.js';
import { migrationsFolder, schema, type Db } from '../src/db/index.js';
import { seed } from '../src/db/seed.js';
import type { BalClient } from '../src/lib/bal.js';
import type { InterviewEngine } from '../src/ai/types.js';

export const PASSWORD = 'Test-Password-123';

/** Postgres в паметта (PGlite) + истинската услуга за бал в същия процес. */
export async function setup(
  opts: {
    ai?: InterviewEngine | null;
    assistant?: AssistantEngine | null;
    config?: Partial<Config>;
    seed?: boolean;
    flags?: Record<string, boolean>;
  } = {},
) {
  const pg = new PGlite();
  const db = drizzle(pg, { schema }) as unknown as Db;
  await migrate(drizzle(pg), { migrationsFolder });
  const config = testConfig(opts.config);
  const tmp = mkdtempSync(join(tmpdir(), 'tvoqtfakul-api-'));
  const balApp = await buildBal({
    internalToken: config.balInternalToken,
    overridesFile: join(tmp, 'overrides.json'),
    rateLimitMax: 100000,
  });
  let balDown = false;
  const bal: BalClient = {
    async call(method, path, body, internal = false) {
      if (balDown) {
        const { BalUnavailableError } = await import('../src/lib/bal.js');
        throw new BalUnavailableError(new Error('down'));
      }
      const r = await balApp.inject({
        method,
        url: path,
        payload: body as object | undefined,
        headers: internal ? { 'x-internal-token': config.balInternalToken } : {},
      });
      return { status: r.statusCode, body: r.body ? r.json() : null };
    },
  };
  if (opts.seed !== false) await seed(db, PASSWORD);
  const app = await buildApp({
    db,
    bal,
    config,
    ai: opts.ai ?? null,
    assistant: opts.assistant ?? null,
    rateLimitMax: 100000,
  });
  // Скритите функции (учители и класове) се включват изрично в техните тестове.
  for (const [key, enabled] of Object.entries(opts.flags ?? {}))
    await db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, key));
  return {
    app,
    db,
    balApp,
    setBalDown: (v: boolean) => (balDown = v),
    async close() {
      await app.close();
      await balApp.close();
      await pg.close();
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

/** Клиент с „бисквитки“ и CSRF заглавка, както браузърът на сайта. */
export class Client {
  cookie = '';
  constructor(private app: FastifyInstance) {}

  async req(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
    headers: Record<string, string> = {},
  ) {
    const r: LightMyRequestResponse = await this.app.inject({
      method,
      url,
      payload,
      headers: {
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(method !== 'GET' ? { 'x-requested-with': 'tvoqtfakul' } : {}),
        ...headers,
      },
    });
    const set = r.cookies.find((c) => c.name === 'tvoqtfakul_session');
    if (set) this.cookie = set.value ? `tvoqtfakul_session=${set.value}` : '';
    return r;
  }
  get = (url: string) => this.req('GET', url);
  post = (url: string, body?: object) => this.req('POST', url, body ?? {});
  put = (url: string, body: object) => this.req('PUT', url, body);
  del = (url: string, body?: object) => this.req('DELETE', url, body);

  async login(email: string, password = PASSWORD) {
    const r = await this.post('/api/auth/login', { email, password });
    if (r.statusCode !== 200) throw new Error(`login ${email}: ${r.statusCode} ${r.body}`);
    return this;
  }
}

export const as = async (app: FastifyInstance, email: string) => new Client(app).login(email);
