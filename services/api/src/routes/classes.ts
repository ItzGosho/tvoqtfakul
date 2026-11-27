import { randomInt } from 'node:crypto';
import { and, count, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Ctx } from '../app.js';
import type { Db } from '../db/index.js';
import { classes, classMembers, profiles, users } from '../db/schema.js';
import { requireApprovedTeacher } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { isOn } from '../lib/flags.js';
import type { BalClient } from '../lib/bal.js';
import { subjectName } from '../lib/admission.js';

// Без 0/O/1/I, за да не се бъркат при диктуване в час.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newJoinCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

interface TargetResult {
  id: string;
  bal?: number | null;
  column?: 'in' | 'close' | 'out' | 'unknown' | null;
  missing?: { anyOf: string[] }[];
  programme?: { name: string; uni: string };
  error?: string;
}

/** Вторият ДЗИ на ученика: ключ DZI:X / DZI2:X, различен от БЕЛ. */
export function secondDzi(grades: Record<string, number>): string | null {
  const k = Object.keys(grades).find((k) => /^DZI2?:/.test(k) && k !== 'DZI:BEL');
  return k ?? null;
}

export interface StudentRisk {
  studentId: string;
  name: string;
  reasons: string[];
}

/**
 * Обобщение за клас. Учителят вижда агрегати за всички и имена САМО на учениците в риск
 * (решение Q16: минимум данни, с изрично съгласие при влизане в класа).
 */
export async function classDashboard(db: Db, bal: BalClient, classId: string) {
  const members = await db
    .select({
      id: users.id,
      name: users.name,
      grades: profiles.grades,
      gender: profiles.gender,
      targets: profiles.targets,
    })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.studentId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(classMembers.classId, classId));

  const columns = { in: 0, close: 0, out: 0, unknown: 0, notEligible: 0 };
  const secondDziCounts: Record<string, number> = {};
  const atRisk: StudentRisk[] = [];
  let withGrades = 0;
  let withTargets = 0;
  let notStarted = 0;

  for (const m of members) {
    const grades = m.grades ?? {};
    const targets = m.targets ?? [];
    const hasGrades = Object.keys(grades).length > 0;
    if (hasGrades) withGrades++;
    if (targets.length) withTargets++;
    if (!hasGrades && !targets.length) {
      notStarted++;
      continue;
    }
    const sd = secondDzi(grades);
    const sdKey = sd ? sd.split(':')[1]! : 'неизбран';
    secondDziCounts[sdKey] = (secondDziCounts[sdKey] ?? 0) + 1;
    if (!targets.length) continue;

    const r = await bal.call<{ results: TargetResult[] }>('POST', '/v1/evaluate-batch', {
      grades,
      gender: m.gender ?? undefined,
      ids: targets,
    });
    const reasons: string[] = [];
    let outCount = 0;
    for (const t of r.body.results) {
      if (t.error) continue;
      if (t.bal === null || t.bal === undefined) {
        columns.notEligible++;
        // Липсва ДЗИ, който целта изисква, а ученикът вече има избран друг втори ДЗИ → рискът е реален.
        const needsDzi = t.missing?.some((g) => g.anyOf.some((k) => /^DZI2?:/.test(k)));
        if (needsDzi && sd)
          reasons.push(`Избраният втори ДЗИ (${subjectName(sdKey)}) не се приема за „${t.programme?.name ?? t.id}“`);
        continue;
      }
      const col = t.column ?? 'unknown';
      columns[col]++;
      if (col === 'out') outCount++;
    }
    const evaluated = r.body.results.filter((t) => !t.error && t.bal !== null && t.bal !== undefined).length;
    if (evaluated > 0 && outCount === evaluated) reasons.push('Всички цели са „Нереалистично“ при сегашните оценки');
    if (reasons.length) atRisk.push({ studentId: m.id, name: m.name, reasons });
  }

  return {
    members: members.length,
    withGrades,
    withTargets,
    notStarted,
    secondDzi: secondDziCounts,
    targetColumns: columns,
    atRisk,
  };
}

async function ownClass(db: Db, req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  const [c] = await db.select().from(classes).where(eq(classes.id, req.params.id));
  if (!c || (c.teacherId !== req.user.id && req.user.role !== 'admin')) {
    reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такъв клас' });
    return null;
  }
  return c;
}

const idParams = { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } } as const;

export default async function classRoutes(app: FastifyInstance, { db, bal }: Ctx) {
  const tag = { tags: ['учител'] };

  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/api/classes')) return;
    if (!(await isOn(db, 'teacher_dashboard')))
      return reply.code(503).send({ statusCode: 503, error: 'Disabled', message: 'Таблото за учители е изключено' });
  });

  app.get('/api/classes', { preHandler: requireApprovedTeacher, schema: tag }, async (req) => {
    const rows = await db
      .select({
        id: classes.id,
        name: classes.name,
        joinCode: classes.joinCode,
        createdAt: classes.createdAt,
        members: count(classMembers.studentId),
      })
      .from(classes)
      .leftJoin(classMembers, eq(classMembers.classId, classes.id))
      .where(eq(classes.teacherId, req.user.id))
      .groupBy(classes.id);
    return rows;
  });

  app.post<{ Body: { name: string } }>(
    '/api/classes',
    {
      preHandler: requireApprovedTeacher,
      schema: {
        ...tag,
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: { name: { type: 'string', minLength: 1, maxLength: 80 } },
        },
      },
    },
    async (req, reply) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const [c] = await db
          .insert(classes)
          .values({ name: req.body.name.trim(), teacherId: req.user.id, joinCode: newJoinCode() })
          .onConflictDoNothing()
          .returning();
        if (c) {
          await audit(db, req, 'class_create', 'class', c.id, null, { name: c.name });
          return reply.code(201).send(c);
        }
      }
      throw new Error('Неуспешно генериране на уникален код');
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/classes/:id/dashboard',
    {
      preHandler: requireApprovedTeacher,
      schema: {
        ...tag,
        params: idParams,
        description: 'Агрегати за класа + имена само на учениците в риск (с тяхното съгласие).',
      },
    },
    async (req, reply) => {
      const c = await ownClass(db, req, reply);
      if (!c) return;
      return { class: { id: c.id, name: c.name, joinCode: c.joinCode }, ...(await classDashboard(db, bal, c.id)) };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/classes/:id/rotate-code',
    {
      preHandler: requireApprovedTeacher,
      schema: { ...tag, params: idParams, description: 'Нов код за влизане (старият спира).' },
    },
    async (req, reply) => {
      const c = await ownClass(db, req, reply);
      if (!c) return;
      const [u] = await db.update(classes).set({ joinCode: newJoinCode() }).where(eq(classes.id, c.id)).returning();
      await audit(db, req, 'class_rotate_code', 'class', c.id);
      return { joinCode: u!.joinCode };
    },
  );

  app.delete<{ Params: { id: string; studentId: string } }>(
    '/api/classes/:id/members/:studentId',
    {
      preHandler: requireApprovedTeacher,
      schema: {
        ...tag,
        params: {
          type: 'object',
          properties: { id: { type: 'string', format: 'uuid' }, studentId: { type: 'string', format: 'uuid' } },
        },
      },
    },
    async (req, reply) => {
      const c = await ownClass(db, req, reply);
      if (!c) return;
      await db
        .delete(classMembers)
        .where(and(eq(classMembers.classId, c.id), eq(classMembers.studentId, req.params.studentId)));
      await audit(db, req, 'class_remove_member', 'class', c.id, { studentId: req.params.studentId });
      return { ok: true };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/classes/:id',
    { preHandler: requireApprovedTeacher, schema: { ...tag, params: idParams } },
    async (req, reply) => {
      const c = await ownClass(db, req, reply);
      if (!c) return;
      await db.delete(classes).where(eq(classes.id, c.id));
      await audit(db, req, 'class_delete', 'class', c.id, { name: c.name });
      return { ok: true };
    },
  );
}
