/**
 * Кариерни консултанти и въпроси с изчакване.
 *
 *   кандидат пита за университет → консултант от университета; ако няма → общ консултант;
 *   ако няма никой → не създаваме въпрос, а даваме официалния контакт на университета.
 *
 * Консултантът отговаря в работното си време; кандидатът вижда отговора в „Моите въпроси“.
 * Кандидатът има най-много 3 отворени въпроса. Консултантът може да затвори или докладва въпрос.
 */
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Ctx } from '../app.js';
import { consultantQuestions, profiles, users, type WorkingHours } from '../db/schema.js';
import { admissionsContact } from '../lib/amenities.js';
import { audit } from '../lib/audit.js';
import { requireApprovedConsultant, requireRole } from '../lib/auth.js';
import { approvedConsultants, consultantCard, hoursSchema, routeQuestion } from '../lib/consultants.js';
import { isOn } from '../lib/flags.js';
import { universityByCode } from '../lib/places.js';

const MAX_OPEN = 3;

const err = (reply: FastifyReply, code: number, message: string) =>
  reply.code(code).send({ statusCode: code, error: code === 404 ? 'Not Found' : 'Unprocessable', message });

export default async function consultantRoutes(app: FastifyInstance, { db }: Ctx) {
  const tag = { tags: ['консултанти'] };

  const approved = () => approvedConsultants(db);
  const route = (uni: string | null) => routeQuestion(db, uni);

  app.get<{ Querystring: { uni?: string } }>(
    '/api/consultants/route',
    {
      schema: {
        ...tag,
        description:
          'Кой би отговорил на въпрос за този университет: target = uni | general | none. При none – официалният контакт на университета, за да питаш сам.',
        querystring: { type: 'object', properties: { uni: { type: 'string', pattern: '^[A-Z]{2,6}$' } } },
      },
    },
    async (req) => {
      const uni = req.query.uni && universityByCode(req.query.uni) ? req.query.uni : null;
      const r = await route(uni);
      return { uni, ...r, contact: uni ? admissionsContact(uni) : null, enabled: await isOn(db, 'consultants') };
    },
  );

  app.get(
    '/api/consultants',
    { schema: { ...tag, description: 'Одобрените консултанти с работно време.' } },
    async () => (await approved()).map(consultantCard),
  );

  // ---------- Кандидат ----------

  app.post<{ Body: { uni?: string | null; text: string; context?: string; shareDirections?: boolean } }>(
    '/api/questions',
    {
      preHandler: requireRole('student'),
      config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
      schema: {
        ...tag,
        description: `Въпрос към консултант. До ${MAX_OPEN} отворени въпроса. 409 + contact, ако няма кой да отговори.`,
        body: {
          type: 'object',
          required: ['text'],
          additionalProperties: false,
          properties: {
            uni: { type: ['string', 'null'], pattern: '^[A-Z]{2,6}$' },
            text: { type: 'string', minLength: 10, maxLength: 2000 },
            context: { type: 'string', maxLength: 200 },
            shareDirections: { type: 'boolean' },
          },
        },
      },
    },
    async (req, reply) => {
      if (!(await isOn(db, 'consultants'))) return err(reply, 403, 'Въпросите към консултанти са спрени');
      const uni = req.body.uni ?? null;
      if (uni && !universityByCode(uni)) return err(reply, 422, 'Непознат университет');
      const r = await route(uni);
      if (r.target === 'none')
        return reply.code(409).send({
          statusCode: 409,
          error: 'No consultant',
          message: 'Все още няма консултант за този въпрос. Пиши директно на университета.',
          contact: uni ? admissionsContact(uni) : null,
        });
      const [{ open }] = (await db
        .select({ open: sql<number>`count(*)::int` })
        .from(consultantQuestions)
        .where(and(eq(consultantQuestions.askerId, req.user.id), eq(consultantQuestions.status, 'open')))) as [
        { open: number },
      ];
      if (open >= MAX_OPEN)
        return err(reply, 429, `Имаш ${MAX_OPEN} отворени въпроса. Изчакай отговор, преди да питаш отново.`);
      let shared = null;
      if (req.body.shareDirections) {
        const [p] = await db.select({ fit: profiles.fit }).from(profiles).where(eq(profiles.userId, req.user.id));
        shared = p?.fit?.directions.map(({ code, name }) => ({ code, name })) ?? null;
      }
      const [q] = await db
        .insert(consultantQuestions)
        .values({
          askerId: req.user.id,
          uni,
          text: req.body.text.trim(),
          context: req.body.context?.trim() || null,
          sharedDirections: shared,
        })
        .returning();
      await audit(db, req, 'question_create', 'question', q!.id, null, { uni, target: r.target });
      return reply.code(201).send({ question: q, target: r.target, consultants: r.consultants });
    },
  );

  app.get(
    '/api/questions/mine',
    { preHandler: requireRole('student'), schema: { ...tag, description: 'Моите въпроси и отговорите им.' } },
    async (req) => {
      const rows = await db
        .select({
          id: consultantQuestions.id,
          uni: consultantQuestions.uni,
          text: consultantQuestions.text,
          context: consultantQuestions.context,
          status: consultantQuestions.status,
          answer: consultantQuestions.answer,
          answeredAt: consultantQuestions.answeredAt,
          seenAt: consultantQuestions.seenAt,
          createdAt: consultantQuestions.createdAt,
          answeredByName: users.name,
          answeredByTitle: users.consultantTitle,
        })
        .from(consultantQuestions)
        .leftJoin(users, eq(users.id, consultantQuestions.answeredBy))
        .where(eq(consultantQuestions.askerId, req.user.id))
        .orderBy(desc(consultantQuestions.createdAt));
      return {
        unread: rows.filter((q) => q.answer && !q.seenAt).length,
        questions: rows.map((q) => ({ ...q, uniName: q.uni ? (universityByCode(q.uni)?.name ?? q.uni) : null })),
      };
    },
  );

  app.post(
    '/api/questions/mine/seen',
    { preHandler: requireRole('student'), schema: { ...tag, description: 'Отбелязва отговорите като прочетени.' } },
    async (req) => {
      await db
        .update(consultantQuestions)
        .set({ seenAt: new Date() })
        .where(
          and(
            eq(consultantQuestions.askerId, req.user.id),
            isNull(consultantQuestions.seenAt),
            sql`${consultantQuestions.answer} is not null`,
          ),
        );
      return { ok: true };
    },
  );

  // ---------- Консултант ----------

  /** Въпросите, които този консултант вижда: за неговия университет; общият вижда общите и тези за университети без консултант. */
  async function visibleTo(user: { id: string; consultantUni?: string | null }) {
    if (user.consultantUni) return eq(consultantQuestions.uni, user.consultantUni);
    const covered = [...new Set((await approved()).map((c) => c.consultantUni).filter((u): u is string => !!u))];
    return covered.length
      ? or(isNull(consultantQuestions.uni), sql`${consultantQuestions.uni} not in ${covered}`)!
      : undefined;
  }

  app.get<{ Querystring: { status?: 'open' | 'answered' | 'closed' | 'reported' } }>(
    '/api/consultant/questions',
    {
      preHandler: requireApprovedConsultant,
      schema: {
        ...tag,
        description: 'Входящи въпроси на консултанта.',
        querystring: {
          type: 'object',
          properties: { status: { type: 'string', enum: ['open', 'answered', 'closed', 'reported'] } },
        },
      },
    },
    async (req) => {
      const scope = await visibleTo(req.user);
      const rows = await db
        .select({
          id: consultantQuestions.id,
          uni: consultantQuestions.uni,
          text: consultantQuestions.text,
          context: consultantQuestions.context,
          sharedDirections: consultantQuestions.sharedDirections,
          status: consultantQuestions.status,
          answer: consultantQuestions.answer,
          answeredAt: consultantQuestions.answeredAt,
          createdAt: consultantQuestions.createdAt,
          askerName: users.name,
        })
        .from(consultantQuestions)
        .innerJoin(users, eq(users.id, consultantQuestions.askerId))
        .where(and(scope, req.query.status ? eq(consultantQuestions.status, req.query.status) : undefined))
        .orderBy(asc(consultantQuestions.createdAt));
      // Консултантът вижда само първото име на кандидата.
      return rows.map(({ askerName, ...q }) => ({ ...q, askerFirstName: askerName.split(/\s+/)[0] }));
    },
  );

  async function ownQuestion(req: { user: { id: string; consultantUni?: string | null } }, id: string) {
    const scope = await visibleTo(req.user);
    const [q] = await db
      .select()
      .from(consultantQuestions)
      .where(and(eq(consultantQuestions.id, id), scope));
    return q;
  }

  const idParams = { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } } as const;

  app.post<{ Params: { id: string }; Body: { answer: string } }>(
    '/api/consultant/questions/:id/answer',
    {
      preHandler: requireApprovedConsultant,
      schema: {
        ...tag,
        params: idParams,
        body: {
          type: 'object',
          required: ['answer'],
          additionalProperties: false,
          properties: { answer: { type: 'string', minLength: 2, maxLength: 4000 } },
        },
      },
    },
    async (req, reply) => {
      const q = await ownQuestion(req, req.params.id);
      if (!q) return err(reply, 404, 'Няма такъв въпрос');
      const [u] = await db
        .update(consultantQuestions)
        .set({
          answer: req.body.answer.trim(),
          answeredBy: req.user.id,
          answeredAt: new Date(),
          status: 'answered',
          seenAt: null,
        })
        .where(eq(consultantQuestions.id, q.id))
        .returning();
      await audit(db, req, 'question_answer', 'question', q.id, { status: q.status }, { status: 'answered' });
      return u;
    },
  );

  for (const [action, status] of [
    ['close', 'closed'],
    ['report', 'reported'],
  ] as const)
    app.post<{ Params: { id: string } }>(
      `/api/consultant/questions/:id/${action}`,
      {
        preHandler: requireApprovedConsultant,
        schema: {
          ...tag,
          params: idParams,
          description: action === 'report' ? 'Докладва злоупотреба на администратора.' : 'Затваря въпроса.',
        },
      },
      async (req, reply) => {
        const q = await ownQuestion(req, req.params.id);
        if (!q) return err(reply, 404, 'Няма такъв въпрос');
        await db.update(consultantQuestions).set({ status }).where(eq(consultantQuestions.id, q.id));
        await audit(db, req, `question_${action}`, 'question', q.id, { status: q.status }, { status });
        return { id: q.id, status };
      },
    );

  app.put<{ Body: { hours?: WorkingHours; title?: string } }>(
    '/api/consultant/me',
    {
      preHandler: requireRole('consultant'),
      schema: {
        ...tag,
        description: 'Консултантът променя работното си време и длъжността.',
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { hours: hoursSchema, title: { type: 'string', minLength: 2, maxLength: 120 } },
        },
      },
    },
    async (req) => {
      const [u] = await db
        .update(users)
        .set({
          ...(req.body.hours && { consultantHours: req.body.hours }),
          ...(req.body.title && { consultantTitle: req.body.title.trim() }),
        })
        .where(eq(users.id, req.user.id))
        .returning();
      return consultantCard(u!);
    },
  );

  app.get(
    '/api/consultant/me',
    {
      preHandler: requireRole('consultant'),
      schema: { ...tag, description: 'Профилът на консултанта и брой отворени въпроси.' },
    },
    async (req) => {
      const [u] = await db.select().from(users).where(eq(users.id, req.user.id));
      const scope = await visibleTo(req.user);
      const [{ open }] = (await db
        .select({ open: sql<number>`count(*)::int` })
        .from(consultantQuestions)
        .where(and(scope, eq(consultantQuestions.status, 'open')))) as [{ open: number }];
      return { ...consultantCard(u!), status: u!.teacherStatus, proofUrl: u!.consultantProofUrl, open };
    },
  );

  // ---------- Администратор ----------

  const admin = requireRole('admin');

  app.get<{ Querystring: { status?: 'pending' | 'approved' | 'rejected' } }>(
    '/api/admin/consultants',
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
      (
        await db
          .select()
          .from(users)
          .where(
            and(eq(users.role, 'consultant'), req.query.status ? eq(users.teacherStatus, req.query.status) : undefined),
          )
          .orderBy(desc(users.createdAt))
      ).map((u) => ({
        ...consultantCard(u),
        email: u.email,
        proofUrl: u.consultantProofUrl,
        status: u.teacherStatus,
        blocked: u.blocked,
        createdAt: u.createdAt,
      })),
  );

  app.post<{ Params: { id: string }; Body: { approve: boolean } }>(
    '/api/admin/consultants/:id/decision',
    {
      preHandler: admin,
      schema: {
        ...tag,
        params: idParams,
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
        .where(and(eq(users.id, req.params.id), eq(users.role, 'consultant')));
      if (!u) return err(reply, 404, 'Няма такъв консултант');
      const status = req.body.approve ? 'approved' : 'rejected';
      await db.update(users).set({ teacherStatus: status }).where(eq(users.id, u.id));
      await audit(db, req, 'consultant_decision', 'user', u.id, { status: u.teacherStatus }, { status });
      return { id: u.id, status };
    },
  );

  app.post<{ Params: { id: string }; Body: { blocked: boolean } }>(
    '/api/admin/users/:id/block',
    {
      preHandler: admin,
      schema: {
        ...tag,
        description:
          'Блокира или отблокира потребител (злоупотреба). Блокираният не може да влиза; сесиите му стават невалидни.',
        params: idParams,
        body: {
          type: 'object',
          required: ['blocked'],
          additionalProperties: false,
          properties: { blocked: { type: 'boolean' } },
        },
      },
    },
    async (req, reply) => {
      const [u] = await db.select().from(users).where(eq(users.id, req.params.id));
      if (!u) return err(reply, 404, 'Няма такъв потребител');
      if (u.role === 'admin') return err(reply, 422, 'Администратор не може да бъде блокиран');
      await db
        .update(users)
        .set({ blocked: req.body.blocked, tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, u.id));
      await audit(db, req, 'user_block', 'user', u.id, { blocked: u.blocked }, { blocked: req.body.blocked });
      return { id: u.id, blocked: req.body.blocked };
    },
  );

  app.get(
    '/api/admin/questions/reported',
    { preHandler: admin, schema: { ...tag, description: 'Докладвани въпроси.' } },
    async () =>
      db
        .select({
          id: consultantQuestions.id,
          text: consultantQuestions.text,
          uni: consultantQuestions.uni,
          askerId: consultantQuestions.askerId,
          askerEmail: users.email,
          createdAt: consultantQuestions.createdAt,
        })
        .from(consultantQuestions)
        .innerJoin(users, eq(users.id, consultantQuestions.askerId))
        .where(inArray(consultantQuestions.status, ['reported'])),
  );
}
