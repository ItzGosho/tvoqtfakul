import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app.js';
import { aiInterviews, classes, classMembers, profiles, users, auditLog, type Preferences } from '../db/schema.js';
import { requireRole, requireUser, verifyPassword } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { daysUntil, dziDates } from '../lib/data.js';
import { publicUser } from './auth.js';

export const gradesSchema = {
  type: 'object',
  description: 'Оценки: "DZI:BEL", "DZI2:ENG", "DIP:MATH", "DIP:AVG", "EXAM:KSI_MATH" → 2.00–6.00',
  propertyNames: { pattern: '^(DZI|DZI2|DIP|EXAM):[A-Z][A-Z_0-9]*$' },
  additionalProperties: { type: 'number', minimum: 2, maximum: 6 },
  maxProperties: 60,
} as const;

export const profileOut = (p: typeof profiles.$inferSelect | undefined) => ({
  grades: p?.grades ?? {},
  gender: p?.gender ?? null,
  targets: p?.targets ?? [],
  graduationYear: p?.graduationYear ?? null,
  fit: p?.fit ?? null,
  preferences: p?.preferences ?? null,
  updatedAt: p?.updatedAt ?? null,
});

export const preferencesSchema = {
  type: 'object',
  description: 'Предпочитания: градове (sofia, plovdiv, varna…), нужда от общежитие, работа докато учиш, чужбина.',
  additionalProperties: false,
  required: ['cities', 'needsDorm', 'workWhileStudying', 'abroad'],
  properties: {
    cities: { type: 'array', items: { type: 'string', pattern: '^[a-z-]{2,40}$' }, maxItems: 20, uniqueItems: true },
    needsDorm: { type: ['boolean', 'null'] },
    workWhileStudying: { type: ['boolean', 'null'] },
    abroad: { type: ['boolean', 'null'] },
  },
} as const;

export default async function meRoutes(app: FastifyInstance, { db, bal }: Ctx) {
  const tag = { tags: ['профил'] };

  async function loadProfile(userId: string) {
    const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    return p;
  }

  app.get('/api/me/profile', { preHandler: requireUser, schema: tag }, async (req) =>
    profileOut(await loadProfile(req.user.id)),
  );

  app.put<{
    Body: {
      grades?: Record<string, number>;
      gender?: 'm' | 'f' | null;
      targets?: string[];
      graduationYear?: number | null;
      preferences?: Preferences | null;
    };
  }>(
    '/api/me/profile',
    {
      preHandler: requireUser,
      schema: {
        ...tag,
        description:
          'Запис на оценки, пол (нужен само за специалности с отделни минимуми), цели. Полетата са по избор.',
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            grades: gradesSchema,
            gender: { type: ['string', 'null'], enum: ['m', 'f', null] },
            targets: { type: 'array', items: { type: 'string', maxLength: 120 }, maxItems: 20, uniqueItems: true },
            graduationYear: { type: ['integer', 'null'], minimum: 2020, maximum: 2100 },
            preferences: { anyOf: [preferencesSchema, { type: 'null' }] },
          },
        },
      },
    },
    async (req, reply) => {
      const b = req.body;
      if (b.targets?.length) {
        // Проверка, че целите съществуват в каталога (услугата за бал).
        const r = await bal.call<{ results: { id: string; error?: string }[] }>('POST', '/v1/evaluate-batch', {
          grades: {},
          ids: b.targets,
        });
        const bad = r.body.results.filter((x) => x.error).map((x) => x.id);
        if (bad.length)
          return reply.code(422).send({
            statusCode: 422,
            error: 'Unknown programmes',
            message: `Непознати специалности: ${bad.join(', ')}`,
          });
      }
      const set = {
        ...(b.grades !== undefined && { grades: b.grades }),
        ...(b.gender !== undefined && { gender: b.gender }),
        ...(b.targets !== undefined && { targets: b.targets }),
        ...(b.graduationYear !== undefined && { graduationYear: b.graduationYear }),
        ...(b.preferences !== undefined && { preferences: b.preferences }),
        updatedAt: new Date(),
      };
      const [p] = await db
        .insert(profiles)
        .values({ userId: req.user.id, ...set })
        .onConflictDoUpdate({ target: profiles.userId, set })
        .returning();
      return profileOut(p);
    },
  );

  app.get(
    '/api/me/overview',
    {
      preHandler: requireUser,
      schema: {
        ...tag,
        description:
          'Таблото на ученика: бал и колона за всяка цел, дни до ДЗИ, отметките на пътя (`steps`) и следващата стъпка (`next`).',
      },
    },
    async (req) => {
      const p = await loadProfile(req.user.id);
      const profile = profileOut(p);
      const targets = profile.targets.length
        ? (
            await bal.call<{ margin: number; results: unknown[] }>('POST', '/v1/evaluate-batch', {
              grades: profile.grades,
              gender: profile.gender ?? undefined,
              ids: profile.targets,
            })
          ).body
        : { margin: null, results: [] };
      const d = dziDates();
      // Пътят на ученика като отметки; първата неотметната е „следващата стъпка“ на таблото.
      const steps = [
        { id: 'direction', title: 'Открий посока', done: !!profile.fit },
        { id: 'grades', title: 'Въведи оценките си', done: !!profile.grades['DIP:AVG'] && !!profile.grades['DZI:BEL'] },
        { id: 'targets', title: 'Добави специалности към целите', done: profile.targets.length > 0 },
        {
          id: 'secondDzi',
          title: 'Избери втори ДЗИ',
          done: Object.keys(profile.grades).some((k) => /^DZI2?:/.test(k) && k !== 'DZI:BEL'),
        },
      ];
      return {
        profile,
        targets,
        steps,
        next: steps.find((x) => !x.done)?.id ?? 'prepare',
        countdown: {
          belDzi: d.belDzi,
          secondDzi: d.secondDzi,
          daysToBelDzi: daysUntil(d.belDzi),
          daysToSecondDzi: daysUntil(d.secondDzi),
          dziApplication: d.application,
        },
      };
    },
  );

  // ---------- Класове (от страна на ученика) ----------

  app.post<{ Body: { code: string; consent: boolean } }>(
    '/api/me/classes/join',
    {
      preHandler: requireRole('student'),
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        ...tag,
        description:
          'Влизане в клас с код от учителя. consent=true е задължително: ученикът позволява учителят да вижда името му, ако е в риск.',
        body: {
          type: 'object',
          required: ['code', 'consent'],
          additionalProperties: false,
          properties: { code: { type: 'string', minLength: 4, maxLength: 12 }, consent: { type: 'boolean' } },
        },
      },
    },
    async (req, reply) => {
      if (!req.body.consent)
        return reply.code(422).send({ statusCode: 422, error: 'Consent required', message: 'Нужно е съгласие' });
      const [c] = await db
        .select({ id: classes.id, name: classes.name })
        .from(classes)
        .where(eq(classes.joinCode, req.body.code.trim().toUpperCase()));
      if (!c) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма клас с този код' });
      await db
        .insert(classMembers)
        .values({ classId: c.id, studentId: req.user.id, consentAt: new Date() })
        .onConflictDoNothing();
      await audit(db, req, 'class_join', 'class', c.id);
      return { class: c };
    },
  );

  app.get('/api/me/classes', { preHandler: requireUser, schema: tag }, async (req) =>
    db
      .select({ id: classes.id, name: classes.name, teacher: users.name, joinedAt: classMembers.joinedAt })
      .from(classMembers)
      .innerJoin(classes, eq(classes.id, classMembers.classId))
      .innerJoin(users, eq(users.id, classes.teacherId))
      .where(eq(classMembers.studentId, req.user.id)),
  );

  app.delete<{ Params: { id: string } }>(
    '/api/me/classes/:id',
    {
      preHandler: requireUser,
      schema: {
        ...tag,
        description: 'Напускане на клас (оттегляне на съгласието).',
        params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } },
      },
    },
    async (req) => {
      await db
        .delete(classMembers)
        .where(and(eq(classMembers.classId, req.params.id), eq(classMembers.studentId, req.user.id)));
      await audit(db, req, 'class_leave', 'class', req.params.id);
      return { ok: true };
    },
  );

  // ---------- Права по GDPR ----------

  app.get(
    '/api/me/export',
    {
      preHandler: requireUser,
      schema: { ...tag, description: 'Всички мои данни (право на преносимост, чл. 20 GDPR).' },
    },
    async (req, reply) => {
      const [u] = await db.select().from(users).where(eq(users.id, req.user.id));
      const data = {
        exportedAt: new Date().toISOString(),
        user: publicUser(u!),
        createdAt: u!.createdAt,
        profile: profileOut(await loadProfile(req.user.id)),
        classes: await db.select().from(classMembers).where(eq(classMembers.studentId, req.user.id)),
        interviews: await db
          .select({
            id: aiInterviews.id,
            status: aiInterviews.status,
            result: aiInterviews.result,
            createdAt: aiInterviews.createdAt,
          })
          .from(aiInterviews)
          .where(eq(aiInterviews.userId, req.user.id))
          .orderBy(desc(aiInterviews.createdAt)),
        auditTrail: await db
          .select({ action: auditLog.action, entity: auditLog.entity, at: auditLog.at })
          .from(auditLog)
          .where(eq(auditLog.actorId, req.user.id))
          .orderBy(desc(auditLog.at))
          .limit(500),
      };
      reply.header('content-disposition', 'attachment; filename="tvoqtfakul-moite-danni.json"');
      return data;
    },
  );

  app.delete<{ Body: { password: string } }>(
    '/api/me',
    {
      preHandler: requireUser,
      schema: {
        ...tag,
        description: 'Изтриване на профила и всички данни (право на изтриване, чл. 17 GDPR). Иска паролата.',
        body: {
          type: 'object',
          required: ['password'],
          additionalProperties: false,
          properties: { password: { type: 'string', maxLength: 200 } },
        },
      },
    },
    async (req, reply) => {
      const [u] = await db.select().from(users).where(eq(users.id, req.user.id));
      if (!u || !(await verifyPassword(u.passwordHash, req.body.password)))
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'Грешна парола' });
      if (u.role === 'admin')
        return reply
          .code(403)
          .send({ statusCode: 403, error: 'Forbidden', message: 'Администратор не може да се изтрие сам' });
      await audit(db, req, 'account_delete', 'user', u.id);
      await db.delete(users).where(eq(users.id, u.id)); // каскадно: профил, членства, класове, интервюта
      reply.clearCookie('tvoqtfakul_session', { path: '/' });
      return { ok: true };
    },
  );
}
