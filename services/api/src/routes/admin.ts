import { and, count, desc, eq, gte, lt, sql, sum } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app.js';
import { aiInterviews, aiUsage, auditLog, classes, featureFlags, users } from '../db/schema.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { parseCsv } from '../lib/csv.js';
import { monthStart } from '../ai/budget.js';

const MIN_CSV_COLUMNS = ['programme_id', 'year', 'round', 'group', 'min_bal', 'source_url'] as const;

export default async function adminRoutes(app: FastifyInstance, { db, bal, config }: Ctx) {
  const tag = { tags: ['администрация'] };
  const admin = requireRole('admin');

  app.get('/api/admin/stats', { preHandler: admin, schema: tag }, async () => {
    const byRole = await db.select({ role: users.role, n: count() }).from(users).groupBy(users.role);
    const [cls] = await db.select({ n: count() }).from(classes);
    const [intv] = await db.select({ n: count() }).from(aiInterviews).where(eq(aiInterviews.status, 'done'));
    const [pending] = await db.select({ n: count() }).from(users).where(eq(users.teacherStatus, 'pending'));
    return {
      users: Object.fromEntries(byRole.map((r) => [r.role, r.n])),
      classes: cls?.n ?? 0,
      finishedInterviews: intv?.n ?? 0,
      pendingTeachers: pending?.n ?? 0,
    };
  });

  // ---------- Учители ----------

  app.get<{ Querystring: { status?: 'pending' | 'approved' | 'rejected' } }>(
    '/api/admin/teachers',
    {
      preHandler: admin,
      schema: {
        ...tag,
        querystring: {
          type: 'object',
          properties: { status: { type: 'string', enum: ['pending', 'approved', 'rejected'] } },
        },
      },
    },
    async (req) =>
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          school: users.school,
          teacherStatus: users.teacherStatus,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.role, 'teacher'), req.query.status ? eq(users.teacherStatus, req.query.status) : undefined))
        .orderBy(desc(users.createdAt)),
  );

  app.post<{ Params: { id: string }; Body: { approve: boolean } }>(
    '/api/admin/teachers/:id/decision',
    {
      preHandler: admin,
      schema: {
        ...tag,
        params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } },
        body: {
          type: 'object',
          required: ['approve'],
          additionalProperties: false,
          properties: { approve: { type: 'boolean' } },
        },
      },
    },
    async (req, reply) => {
      const [u] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, req.params.id), eq(users.role, 'teacher')));
      if (!u) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такъв учител' });
      const status = req.body.approve ? 'approved' : 'rejected';
      await db.update(users).set({ teacherStatus: status }).where(eq(users.id, u.id));
      await audit(
        db,
        req,
        'teacher_decision',
        'user',
        u.id,
        { teacherStatus: u.teacherStatus },
        { teacherStatus: status },
      );
      return { id: u.id, teacherStatus: status };
    },
  );

  // ---------- Формули и минимуми (през услугата за бал) ----------

  app.post<{ Body: { expr: string; maxBal?: number } }>(
    '/api/admin/formulas/validate',
    {
      preHandler: admin,
      schema: {
        ...tag,
        description: 'Проверка на формула на живо (докато админът пише).',
        body: {
          type: 'object',
          required: ['expr'],
          additionalProperties: false,
          properties: { expr: { type: 'string', maxLength: 2000 }, maxBal: { type: 'number' } },
        },
      },
    },
    async (req) => (await bal.call('POST', '/v1/validate', req.body)).body,
  );

  app.put<{
    Params: { id: string };
    Body: { expr: string; maxBal: number; year?: number; sourceUrl: string; sourceNote?: string; notes?: string };
  }>(
    '/api/admin/programmes/:id',
    {
      preHandler: admin,
      schema: {
        ...tag,
        description:
          'Редакция на формула. Записва се само ако минава проверката „всички 6.00 = максимума“. Източникът е задължителен.',
        body: {
          type: 'object',
          required: ['expr', 'maxBal', 'sourceUrl'],
          additionalProperties: false,
          properties: {
            expr: { type: 'string', maxLength: 2000 },
            maxBal: { type: 'number', minimum: 1, maximum: 100 },
            year: { type: 'integer', minimum: 2020, maximum: 2100 },
            sourceUrl: { type: 'string', pattern: '^https?://', maxLength: 1000 },
            sourceNote: { type: 'string', maxLength: 500 },
            notes: { type: 'string', maxLength: 2000 },
          },
        },
      },
    },
    async (req, reply) => {
      const r = await bal.call<{ before: unknown; after: unknown }>(
        'PUT',
        `/internal/programmes/${encodeURIComponent(req.params.id)}`,
        req.body,
        true,
      );
      if (r.status !== 200) return reply.code(r.status).send(r.body);
      await audit(db, req, 'formula_update', 'programme', req.params.id, r.body.before, r.body.after);
      return r.body.after;
    },
  );

  app.post<{ Body: { csv: string } }>(
    '/api/admin/minimums/import',
    {
      preHandler: admin,
      bodyLimit: 2 * 1024 * 1024,
      schema: {
        ...tag,
        description: `Импорт на минимални балове от CSV с колони: ${MIN_CSV_COLUMNS.join(', ')}.`,
        body: {
          type: 'object',
          required: ['csv'],
          additionalProperties: false,
          properties: { csv: { type: 'string', maxLength: 2_000_000 } },
        },
      },
    },
    async (req, reply) => {
      const records = parseCsv(req.body.csv);
      if (!records.length) return reply.code(422).send({ statusCode: 422, error: 'Empty', message: 'Няма редове' });
      const missingCols = MIN_CSV_COLUMNS.filter((c) => !(c in records[0]!));
      if (missingCols.length)
        return reply
          .code(422)
          .send({ statusCode: 422, error: 'Bad header', message: `Липсват колони: ${missingCols.join(', ')}` });
      const rows = records.map((r) => ({
        programmeId: r.programme_id!,
        year: Number(r.year),
        round: r.round!,
        group: r.group || 'общо',
        minBal: Number(String(r.min_bal).replace(',', '.')),
        sourceUrl: r.source_url!,
      }));
      const bad = rows.findIndex((r) => !Number.isInteger(r.year) || !Number.isFinite(r.minBal));
      if (bad >= 0)
        return reply
          .code(422)
          .send({ statusCode: 422, error: 'Bad row', message: `Ред ${bad + 2}: година или бал не е число` });
      const r = await bal.call('POST', '/internal/minimums', { rows }, true);
      if (r.status !== 200) return reply.code(r.status).send(r.body);
      await audit(db, req, 'minimums_import', 'programme', null, null, {
        rows: rows.length,
        programmes: [...new Set(rows.map((x) => x.programmeId))],
      });
      return r.body;
    },
  );

  // ---------- Одит ----------

  app.get<{ Querystring: { limit?: number; beforeId?: number; entity?: string } }>(
    '/api/admin/audit',
    {
      preHandler: admin,
      schema: {
        ...tag,
        querystring: {
          type: 'object',
          properties: {
            limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
            beforeId: { type: 'integer' },
            entity: { type: 'string', maxLength: 40 },
          },
        },
      },
    },
    async (req) =>
      db
        .select({
          id: auditLog.id,
          action: auditLog.action,
          entity: auditLog.entity,
          entityId: auditLog.entityId,
          before: auditLog.before,
          after: auditLog.after,
          ip: auditLog.ip,
          at: auditLog.at,
          actor: users.email,
        })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(
          and(
            req.query.beforeId ? lt(auditLog.id, req.query.beforeId) : undefined,
            req.query.entity ? eq(auditLog.entity, req.query.entity) : undefined,
          ),
        )
        .orderBy(desc(auditLog.id))
        .limit(req.query.limit ?? 50),
  );

  // ---------- Флагове ----------

  app.get('/api/admin/flags', { preHandler: admin, schema: tag }, async () =>
    db.select().from(featureFlags).orderBy(featureFlags.key),
  );

  app.put<{ Params: { key: string }; Body: { enabled: boolean } }>(
    '/api/admin/flags/:key',
    {
      preHandler: admin,
      schema: {
        ...tag,
        body: {
          type: 'object',
          required: ['enabled'],
          additionalProperties: false,
          properties: { enabled: { type: 'boolean' } },
        },
      },
    },
    async (req, reply) => {
      const [before] = await db.select().from(featureFlags).where(eq(featureFlags.key, req.params.key));
      if (!before) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такъв флаг' });
      const [after] = await db
        .update(featureFlags)
        .set({ enabled: req.body.enabled, updatedAt: new Date() })
        .where(eq(featureFlags.key, req.params.key))
        .returning();
      await audit(
        db,
        req,
        'flag_update',
        'flag',
        req.params.key,
        { enabled: before.enabled },
        { enabled: after!.enabled },
      );
      return after;
    },
  );

  // ---------- Разход за AI ----------

  app.get('/api/admin/ai-usage', { preHandler: admin, schema: tag }, async () => {
    const from = monthStart();
    const [m] = await db
      .select({
        calls: count(),
        costUsd: sum(aiUsage.costUsd),
        input: sum(aiUsage.inputTokens),
        output: sum(aiUsage.outputTokens),
      })
      .from(aiUsage)
      .where(gte(aiUsage.at, from));
    const daily = await db
      .select({ day: sql<string>`to_char(${aiUsage.at}, 'YYYY-MM-DD')`, calls: count(), costUsd: sum(aiUsage.costUsd) })
      .from(aiUsage)
      .where(gte(aiUsage.at, from))
      .groupBy(sql`1`)
      .orderBy(sql`1`);
    const costEur = Number(m?.costUsd ?? 0) * config.usdToEur;
    return {
      month: from.toISOString().slice(0, 7),
      model: config.aiModel,
      calls: m?.calls ?? 0,
      inputTokens: Number(m?.input ?? 0),
      outputTokens: Number(m?.output ?? 0),
      costEur: Math.round(costEur * 10000) / 10000,
      capEur: config.aiMonthlyCapEur,
      daily: daily.map((d) => ({ day: d.day, calls: d.calls, costEur: Number(d.costUsd ?? 0) * config.usdToEur })),
    };
  });
}
