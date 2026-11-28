/**
 * Вход и права.
 *  - пароли: argon2id (@node-rs/argon2);
 *  - сесия: JWT в httpOnly бисквитка (JavaScript в браузъра не може да я прочете → XSS не краде сесията);
 *  - CSRF: SameSite=Lax + задължителна заглавка `X-Requested-With: tvoqtfakul` + проверка на Origin
 *    за всяка заявка, която променя данни;
 *  - `tokenVersion`: смяна на парола/роля обезсилва всички стари сесии.
 */
import { hash, verify } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/index.js';
import { users } from '../db/schema.js';

export const COOKIE = 'tvoqtfakul_session';
export const SESSION_DAYS = 7;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin' | 'consultant';
  /** Одобрение от администратор (учители и консултанти). */
  teacherStatus: 'none' | 'pending' | 'approved' | 'rejected';
  consultantUni?: string | null;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; tv: number };
    user: SessionUser;
  }
}

export const hashPassword = (p: string) => hash(p);
export const verifyPassword = (h: string, p: string) => verify(h, p).catch(() => false);

/** Фиктивен хеш: при несъществуващ имейл пак правим verify, за да не издаваме по времето кой е регистриран. */
let dummyHash: Promise<string> | undefined;
export const getDummyHash = () => (dummyHash ??= hash('dummy-password-for-timing'));

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export function registerAuth(app: FastifyInstance, db: Db, opts: { webOrigin: string; cookieSecure: boolean }) {
  // req.user е декориран от @fastify/jwt; попълваме го ние след проверка в базата.

  // CSRF защита за всичко, което променя състояние.
  app.addHook('onRequest', async (req, reply) => {
    if (SAFE.has(req.method) || !req.url.startsWith('/api/')) return;
    const origin = req.headers.origin;
    if (origin && origin !== opts.webOrigin)
      return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Непозволен произход на заявката' });
    if (req.headers['x-requested-with'] !== 'tvoqtfakul')
      return reply
        .code(403)
        .send({ statusCode: 403, error: 'Forbidden', message: 'Липсва заглавка X-Requested-With: tvoqtfakul' });
  });

  // Незадължително разпознаване: ако има валидна бисквитка, req.user е попълнен.
  app.addHook('onRequest', async (req) => {
    const token = req.cookies[COOKIE];
    if (!token) return;
    let payload: { sub: string; tv: number };
    try {
      payload = app.jwt.verify<{ sub: string; tv: number }>(token);
    } catch {
      return;
    }
    const [u] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        teacherStatus: users.teacherStatus,
        consultantUni: users.consultantUni,
        blocked: users.blocked,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, payload.sub));
    if (!u || u.blocked || u.tokenVersion !== payload.tv) return;
    const { tokenVersion: _tv, blocked: _b, ...user } = u;
    req.user = user;
  });

  return {
    setSession(reply: FastifyReply, user: { id: string; tokenVersion: number }) {
      const token = app.jwt.sign({ sub: user.id, tv: user.tokenVersion }, { expiresIn: `${SESSION_DAYS}d` });
      reply.setCookie(COOKIE, token, {
        httpOnly: true,
        secure: opts.cookieSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_DAYS * 24 * 3600,
      });
    },
    clearSession(reply: FastifyReply) {
      reply.clearCookie(COOKIE, { path: '/' });
    },
  };
}

const deny = (reply: FastifyReply, code: 401 | 403, message: string) =>
  reply.code(code).send({ statusCode: code, error: code === 401 ? 'Unauthorized' : 'Forbidden', message });

export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return deny(reply, 401, 'Нужен е вход');
}

export function requireRole(...roles: SessionUser['role'][]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) return deny(reply, 401, 'Нужен е вход');
    if (!roles.includes(req.user.role)) return deny(reply, 403, 'Нямаш права за това');
  };
}

export async function requireApprovedConsultant(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return deny(reply, 401, 'Нужен е вход');
  if (req.user.role !== 'consultant') return deny(reply, 403, 'Само за кариерни консултанти');
  if (req.user.teacherStatus !== 'approved') return deny(reply, 403, 'Профилът на консултант още не е одобрен');
}

export async function requireApprovedTeacher(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return deny(reply, 401, 'Нужен е вход');
  if (req.user.role === 'admin') return;
  if (req.user.role !== 'teacher') return deny(reply, 403, 'Само за учители');
  if (req.user.teacherStatus !== 'approved') return deny(reply, 403, 'Учителският профил още не е одобрен');
}
