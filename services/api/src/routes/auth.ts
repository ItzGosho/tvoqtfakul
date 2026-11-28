import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app.js';
import { users, profiles, type WorkingHours } from '../db/schema.js';
import { emailMatchesUni, hoursSchema, uniDomain } from '../lib/consultants.js';
import { universityByCode } from '../lib/places.js';
import { getDummyHash, hashPassword, requireUser, verifyPassword } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { isOn } from '../lib/flags.js';

export const emailSchema = { type: 'string', format: 'email', maxLength: 254 } as const;
export const passwordSchema = { type: 'string', minLength: 10, maxLength: 200 } as const;

export const publicUser = (u: {
  id: string;
  email: string;
  name: string;
  role: string;
  teacherStatus: string;
  school?: string | null;
  consultantUni?: string | null;
  consultantTitle?: string | null;
}) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  teacherStatus: u.teacherStatus,
  school: u.school ?? null,
  ...(u.role === 'consultant' && {
    consultantUni: u.consultantUni ?? null,
    consultantTitle: u.consultantTitle ?? null,
  }),
});

export default async function authRoutes(app: FastifyInstance, { db, session }: Ctx) {
  const tag = { tags: ['вход'] };

  app.post<{
    Body: {
      email: string;
      password: string;
      name: string;
      role?: 'student' | 'teacher' | 'consultant';
      school?: string;
      consultantUni?: string | null;
      consultantTitle?: string;
      consultantProofUrl?: string;
      consultantHours?: WorkingHours;
    };
  }>(
    '/api/auth/register',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
      schema: {
        ...tag,
        description:
          'Регистрация. Кариерните консултанти чакат одобрение от администратор: служебен имейл на домейна на университета (за общ консултант – всеки имейл) и линк към официална страница, на която са посочени.',
        body: {
          type: 'object',
          required: ['email', 'password', 'name'],
          additionalProperties: false,
          properties: {
            email: emailSchema,
            password: passwordSchema,
            name: { type: 'string', minLength: 1, maxLength: 100 },
            role: { type: 'string', enum: ['student', 'teacher', 'consultant'] },
            school: { type: 'string', maxLength: 200 },
            consultantUni: { type: ['string', 'null'], pattern: '^[A-Z]{2,6}$' },
            consultantTitle: { type: 'string', minLength: 2, maxLength: 120 },
            consultantProofUrl: { type: 'string', format: 'uri', pattern: '^https://', maxLength: 500 },
            consultantHours: hoursSchema,
          },
        },
      },
    },
    async (req, reply) => {
      const role = req.body.role ?? 'student';
      const forbid = (message: string) => reply.code(403).send({ statusCode: 403, error: 'Forbidden', message });
      const invalid = (message: string) => reply.code(422).send({ statusCode: 422, error: 'Unprocessable', message });
      if (!(await isOn(db, 'registration'))) return forbid('Регистрацията е затворена');
      if (role === 'teacher' && !(await isOn(db, 'teacher_registration')))
        return forbid('Учителските заявки са спрени');
      const email = req.body.email.trim().toLowerCase();
      if (role === 'consultant') {
        if (!(await isOn(db, 'consultants'))) return forbid('Регистрацията на консултанти е спряна');
        const uni = req.body.consultantUni ?? null;
        if (uni && !universityByCode(uni)) return invalid('Непознат университет');
        if (uni && !emailMatchesUni(email, uni))
          return invalid(`Използвай служебния си имейл на домейна @${uniDomain(uni)}`);
        if (!req.body.consultantProofUrl || !req.body.consultantTitle)
          return invalid('Посочи длъжност и линк към официална страница, на която си посочен');
      }
      const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (exists)
        return reply.code(409).send({ statusCode: 409, error: 'Conflict', message: 'Вече има профил с този имейл' });
      const [u] = await db
        .insert(users)
        .values({
          email,
          passwordHash: await hashPassword(req.body.password),
          name: req.body.name.trim(),
          role,
          teacherStatus: role === 'teacher' || role === 'consultant' ? 'pending' : 'none',
          school: req.body.school?.trim() || null,
          ...(role === 'consultant' && {
            consultantUni: req.body.consultantUni ?? null,
            consultantTitle: req.body.consultantTitle!.trim(),
            consultantProofUrl: req.body.consultantProofUrl!,
            consultantHours: req.body.consultantHours ?? [],
          }),
        })
        .returning();
      await db.insert(profiles).values({ userId: u!.id });
      req.user = publicUser(u!) as typeof req.user;
      await audit(db, req, 'register', 'user', u!.id, null, { role });
      session.setSession(reply, u!);
      return reply.code(201).send({ user: publicUser(u!) });
    },
  );

  app.post<{ Body: { email: string; password: string } }>(
    '/api/auth/login',
    {
      // Защита от налучкване на пароли: 10 опита на минута от един IP.
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        ...tag,
        body: {
          type: 'object',
          required: ['email', 'password'],
          additionalProperties: false,
          properties: { email: { type: 'string', maxLength: 254 }, password: { type: 'string', maxLength: 200 } },
        },
      },
    },
    async (req, reply) => {
      const email = req.body.email.trim().toLowerCase();
      const [u] = await db.select().from(users).where(eq(users.email, email));
      const ok = await verifyPassword(u?.passwordHash ?? (await getDummyHash()), req.body.password);
      if (!u || !ok)
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'Грешен имейл или парола' });
      if (u.blocked)
        return reply
          .code(403)
          .send({ statusCode: 403, error: 'Forbidden', message: 'Профилът е блокиран от администратор' });
      session.setSession(reply, u);
      return { user: publicUser(u) };
    },
  );

  app.post('/api/auth/logout', { schema: tag }, async (_req, reply) => {
    session.clearSession(reply);
    return { ok: true };
  });

  app.post(
    '/api/auth/logout-all',
    { preHandler: requireUser, schema: { ...tag, description: 'Изход от всички устройства' } },
    async (req, reply) => {
      await db
        .update(users)
        .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, req.user.id));
      session.clearSession(reply);
      return { ok: true };
    },
  );

  app.get('/api/auth/me', { schema: { ...tag, description: 'Текущият потребител или 401' } }, async (req, reply) => {
    if (!req.user) return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'Не си влязъл' });
    return { user: req.user };
  });

  app.put<{ Body: { current: string; next: string } }>(
    '/api/auth/password',
    {
      preHandler: requireUser,
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
      schema: {
        ...tag,
        body: {
          type: 'object',
          required: ['current', 'next'],
          additionalProperties: false,
          properties: { current: { type: 'string', maxLength: 200 }, next: passwordSchema },
        },
      },
    },
    async (req, reply) => {
      const [u] = await db.select().from(users).where(eq(users.id, req.user.id));
      if (!u || !(await verifyPassword(u.passwordHash, req.body.current)))
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'Грешна текуща парола' });
      const [next] = await db
        .update(users)
        .set({ passwordHash: await hashPassword(req.body.next), tokenVersion: u.tokenVersion + 1 })
        .where(eq(users.id, u.id))
        .returning();
      await audit(db, req, 'password_change', 'user', u.id);
      session.setSession(reply, next!);
      return { ok: true };
    },
  );
}
