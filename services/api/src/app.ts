/**
 * Основното REST API на „Твоят факултет“: акаунти, роли, профил, класове, админ панел, AI интервю,
 * календар и план за БЕЛ. Баловете се смятат от отделната микроуслуга `bal` (виж lib/bal.ts).
 * Документация (OpenAPI): GET /api/docs
 */
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { Config } from './config.js';
import type { Db } from './db/index.js';
import { BalUnavailableError, type BalClient } from './lib/bal.js';
import { registerAuth } from './lib/auth.js';
import { ensureFlags } from './lib/flags.js';
import type { InterviewEngine } from './ai/types.js';
import type { AssistantEngine } from './ai/assistant.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import classRoutes from './routes/classes.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import infoRoutes from './routes/info.js';
import exploreRoutes from './routes/explore.js';
import consultantRoutes from './routes/consultants.js';
import assistantRoutes from './routes/assistant.js';
import compareRoutes from './routes/compare.js';
import { popularity } from './lib/popularity.js';

export interface Ctx {
  db: Db;
  bal: BalClient;
  config: Config;
  /** Двигател с Claude; null → само демо двигател. */
  ai: InterviewEngine | null;
  /** AI помощник „Попитай“ с Claude; null → демо (отговаря директно от откъсите). */
  assistant: AssistantEngine | null;
  session: ReturnType<typeof registerAuth>;
  /** Интерес към направленията (за най-популярните в „Сравни“). */
  popularity: ReturnType<typeof popularity>;
}

export interface BuildOptions {
  db: Db;
  bal: BalClient;
  config: Config;
  ai?: InterviewEngine | null;
  assistant?: AssistantEngine | null;
  logger?: boolean;
  /** Глобален лимит заявки/минута от IP (тестовете го вдигат). */
  rateLimitMax?: number;
}

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger
      ? { redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'] }
      : false,
    trustProxy: true, // зад Caddy: истинският IP идва от X-Forwarded-For
    bodyLimit: 256 * 1024,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: 'array', useDefaults: true } },
  });

  await app.register(helmet, { contentSecurityPolicy: false, global: true });
  await app.register(cookie);
  await app.register(jwt, { secret: opts.config.jwtSecret });
  await app.register(rateLimit, { max: opts.rateLimitMax ?? 300, timeWindow: '1 minute' });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Твоят факултет – основно API',
        description:
          'Акаунти и роли (кандидат, кариерен консултант, администратор), профил с оценки, откриване на направления, AI помощник и AI интервю, въпроси към консултанти, календар, план за БЕЛ.\n\n' +
          'Вход: httpOnly бисквитка `tvoqtfakul_session`. Всяка POST/PUT/DELETE заявка трябва да има заглавка `X-Requested-With: tvoqtfakul`.',
        version: '0.1.0',
        license: { name: 'GPL-3.0', url: 'https://www.gnu.org/licenses/gpl-3.0.html' },
      },
      components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'tvoqtfakul_session' } } },
    },
  });
  await app.register(swaggerUi, { routePrefix: '/api/docs' });

  const session = registerAuth(app, opts.db, {
    webOrigin: opts.config.webOrigin,
    cookieSecure: opts.config.cookieSecure,
  });
  await ensureFlags(opts.db);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof BalUnavailableError) {
      req.log.error({ err }, 'bal unavailable');
      return reply
        .code(503)
        .send({ statusCode: 503, error: 'Service Unavailable', message: 'Услугата за бал временно не отговаря' });
    }
    const v = (
      err as { validation?: { instancePath: string; message?: string; params?: unknown }[]; validationContext?: string }
    ).validation;
    if (v) {
      const fields = v.map((x) => ({
        field: `${(err as { validationContext?: string }).validationContext ?? 'body'}${x.instancePath}`,
        problem: x.message ?? '',
      }));
      return reply.code(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: `Невалидни данни: ${fields.map((f) => `${f.field} ${f.problem}`).join('; ')}`,
        fields,
      });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) {
      req.log.error({ err }, 'unhandled');
      return reply
        .code(500)
        .send({ statusCode: 500, error: 'Internal Server Error', message: 'Нещо се обърка. Опитай пак.' });
    }
    const e = err as Error;
    return reply.code(status).send({ statusCode: status, error: e.name, message: e.message });
  });

  const ctx: Ctx = {
    db: opts.db,
    bal: opts.bal,
    config: opts.config,
    ai: opts.ai ?? null,
    assistant: opts.assistant ?? null,
    session,
    popularity: popularity(opts.db),
  };
  await app.register(authRoutes, ctx);
  await app.register(meRoutes, ctx);
  await app.register(classRoutes, ctx);
  await app.register(adminRoutes, ctx);
  await app.register(aiRoutes, ctx);
  await app.register(infoRoutes, ctx);
  await app.register(exploreRoutes, ctx);
  await app.register(consultantRoutes, ctx);
  await app.register(assistantRoutes, ctx);
  await app.register(compareRoutes, ctx);
  return app;
}
