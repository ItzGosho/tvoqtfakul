/** Публични данни без вход: флагове, направления, календар (+ iCal), план за БЕЛ, ДЗИ. */
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app.js';
import { featureFlags } from '../db/schema.js';
import { belPlan } from '../lib/belplan.js';
import { data, daysUntil, directionByCode, dziDates } from '../lib/data.js';
import { buildIcs, type IcsEvent } from '../lib/ics.js';
import { uniEvents } from '../lib/calendar.js';
import { cityById, universityByCode } from '../lib/places.js';
import { profileByCode } from '../lib/profiles.js';
import { admissionsContact, amenitySummary } from '../lib/amenities.js';

export const NO_PROGRAMMES_NOTE =
  'В това направление още нямаме специалности от нашите 8 университета. Можеш да прочетеш какво представлява и да провериш в други висши училища.';
import { eq } from 'drizzle-orm';

function dziEvents(): IcsEvent[] {
  const d = dziDates();
  const ev: IcsEvent[] = [
    {
      uid: 'dzi-bel-2027@tvoqtfakul.tech',
      title: 'ДЗИ по БЕЛ',
      start: d.belDzi,
      end: new Date(new Date(d.belDzi).getTime() + 4 * 3600_000).toISOString(),
      url: d.sourceUrl,
      description: `Заповед ${d.order}`,
    },
    {
      uid: 'dzi-2-2027@tvoqtfakul.tech',
      title: 'Втори задължителен ДЗИ',
      start: d.secondDzi,
      end: new Date(new Date(d.secondDzi).getTime() + 4 * 3600_000).toISOString(),
      url: d.sourceUrl,
      description: `Заповед ${d.order}`,
    },
  ];
  const app = d.application?.match(/(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})/);
  if (app)
    ev.push({
      uid: 'dzi-application-2027@tvoqtfakul.tech',
      title: 'Заявления за ДЗИ (в училище)',
      start: app[1]!,
      end: app[2]!,
      url: d.sourceUrl,
    });
  return ev;
}

export default async function infoRoutes(app: FastifyInstance, { db, bal, popularity }: Ctx) {
  app.get('/api/health', { schema: { hide: true } }, async (_req, reply) => {
    const dbOk = await db.execute(sql`select 1`).then(
      () => true,
      () => false,
    );
    const balOk = await bal.call('GET', '/health').then(
      (r) => r.status === 200,
      () => false,
    );
    reply.code(dbOk && balOk ? 200 : 503);
    return { ok: dbOk && balOk, db: dbOk, bal: balOk };
  });

  app.get(
    '/api/flags',
    { schema: { tags: ['общи'], description: 'Публичните флагове (кои функции са включени).' } },
    async () => {
      const rows = await db.select().from(featureFlags).where(eq(featureFlags.public, true));
      return Object.fromEntries(rows.map((r) => [r.key, r.enabled]));
    },
  );

  /** Кодовете на направленията, в които имаме поне една специалност (от услугата за бал). */
  async function directionsWithProgrammes() {
    const all = (await bal.call<{ directionCode: string | null }[]>('GET', '/v1/programmes')).body;
    return new Set(all.map((p) => p.directionCode).filter((c): c is string => !!c));
  }

  app.get(
    '/api/directions',
    {
      schema: {
        tags: ['насоки'],
        description:
          '52-те професионални направления (ПМС 125/2002). hasProgrammes=false → още нямаме специалности в него в нашите университети (показва се в каталога с бележка).',
      },
    },
    async () => {
      const withProgrammes = await directionsWithProgrammes();
      return {
        source: data().directionsSource,
        directions: data().directions.map((d) => {
          const p = profileByCode(d.code);
          return {
            ...d,
            curricula: data().curricula.filter((c) => c.direction_code === d.code).length,
            hasProgrammes: withProgrammes.has(d.code),
            summary: p?.summary ?? null,
            schoolSubjects: p?.schoolSubjects ?? [],
            note: withProgrammes.has(d.code) ? null : NO_PROGRAMMES_NOTE,
          };
        }),
      };
    },
  );

  app.get<{ Querystring: { limit: number } }>(
    '/api/directions/popular',
    {
      schema: {
        tags: ['насоки'],
        description:
          'Най-популярните направления в момента (интерес в сайта за 14 дни: „Какво представлява“, сравнение, резултат от теста; един човек – един глас на ден). Без интерес – по броя специалности. Само направления със специалности.',
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { limit: { type: 'integer', minimum: 1, maximum: 52, default: 5 } },
        },
      },
    },
    async (req) => {
      const all = (await bal.call<{ directionCode: string | null }[]>('GET', '/v1/programmes')).body;
      const eligible = new Map<string, number>();
      for (const p of all) if (p.directionCode) eligible.set(p.directionCode, (eligible.get(p.directionCode) ?? 0) + 1);
      await popularity.cleanup();
      const codes = await popularity.top(eligible, req.query.limit);
      return { directions: codes.map((code) => ({ code, name: directionByCode(code)?.name ?? code })) };
    },
  );

  app.get<{ Params: { code: string } }>(
    '/api/directions/:code',
    {
      schema: {
        tags: ['насоки'],
        description:
          'Направление „Какво представлява“: профил (какво се учи, години, професии по НКПД, реализация от РСВУ, на кого подхожда – обобщение на сайта с основание, източници), таблица „Къде се учи“ с удобствата на университетите, учебни планове 1-ви курс.',
      },
    },
    async (req, reply) => {
      const d = directionByCode(req.params.code);
      if (!d) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такова направление' });
      void popularity.bump([d.code], req.ip);
      // Кои университети имат специалности в това направление (от услугата за бал).
      const list = (
        await bal.call<{ id: string; uni: string; name: string; form: string }[]>(
          'GET',
          `/v1/programmes?direction=${encodeURIComponent(d.code)}`,
        )
      ).body;
      const unis = [...new Set(list.map((p) => p.uni))];
      const profile = profileByCode(d.code);
      return {
        ...d,
        profile: profile && { ...profile, fitLabel: 'обобщение на „Твоят факултет“' },
        note: list.length ? null : NO_PROGRAMMES_NOTE,
        curricula: data().curricula.filter((c) => c.direction_code === d.code),
        rsvu: data().rsvu.filter((r) => r.direction_code === d.code),
        universities: unis.map((code) => ({
          code,
          name: universityByCode(code)?.name ?? code,
          programmes: list.filter((p) => p.uni === code).map(({ id, name, form }) => ({ id, name, form })),
        })),
        whereToStudy: unis.map((code) => {
          const u = universityByCode(code);
          return {
            uni: code,
            uniName: u?.name ?? code,
            city: u ? (cityById(u.city)?.name ?? u.city) : null,
            programmes: list.filter((p) => p.uni === code).map(({ id, name, form }) => ({ id, name, form })),
            amenities: amenitySummary(code, d.code),
            contact: admissionsContact(code),
          };
        }),
        abroad: { available: false, note: 'Чужбина: ще бъде добавено. Все още нямаме проверени данни.' },
      };
    },
  );

  app.get(
    '/api/dzi',
    { schema: { tags: ['ДЗИ'], description: 'Дати за ДЗИ 2027, формат на изпитите, скала, минали изпити.' } },
    async () => {
      const d = dziDates();
      return {
        dates: { ...d, daysToBelDzi: daysUntil(d.belDzi), daysToSecondDzi: daysUntil(d.secondDzi) },
        subjects: data().dziProgrammes,
        pointsToGrade: data().pointsToGrade,
        pastPapers: data().pastPapers,
      };
    },
  );

  app.get<{ Querystring: { hoursPerWeek?: number; from?: string } }>(
    '/api/bel/plan',
    {
      schema: {
        tags: ['ДЗИ'],
        description: 'Седмичен план за ДЗИ по БЕЛ до датата на изпита.',
        querystring: {
          type: 'object',
          properties: {
            hoursPerWeek: { type: 'integer', minimum: 1, maximum: 20, default: 4 },
            from: { type: 'string', format: 'date' },
          },
        },
      },
    },
    async (req) =>
      belPlan({ hoursPerWeek: req.query.hoursPerWeek, from: req.query.from ? new Date(req.query.from) : undefined }),
  );

  const unisQuery = {
    type: 'object',
    properties: { unis: { type: 'string', pattern: '^[A-Z]+(,[A-Z]+)*$', description: 'напр. SU,PU' } },
  } as const;

  app.get<{ Querystring: { unis?: string } }>(
    '/api/calendar',
    {
      schema: {
        tags: ['календар'],
        description: 'ДЗИ 2027 + сроковете на университетите (2027, ако са обявени; 2026 като ориентир).',
        querystring: unisQuery,
      },
    },
    async (req) => {
      const unis = req.query.unis ? req.query.unis.split(',') : null;
      return {
        dzi: dziEvents(),
        universities2027: uniEvents(2027, unis),
        universities2026Reference: uniEvents(2026, unis),
        note: 'Сроковете за 2027 се добавят, когато университетите ги обявят. Миналогодишните са само ориентир.',
      };
    },
  );

  app.get<{ Querystring: { unis?: string } }>(
    '/api/calendar.ics',
    { schema: { tags: ['календар'], description: 'Същото като iCal файл за абониране.', querystring: unisQuery } },
    async (req, reply) => {
      const unis = req.query.unis ? req.query.unis.split(',') : null;
      const events: IcsEvent[] = [
        ...dziEvents(),
        ...uniEvents(2027, unis).flatMap((e) => {
          const start = e.start ?? e.end;
          if (!start) return [];
          const uid = createHash('sha1').update(`${e.uni}|${e.event}|${start}`).digest('hex').slice(0, 16);
          return [
            { uid: `${uid}@tvoqtfakul.tech`, title: `${e.uni}: ${e.event}`, start, end: e.end, url: e.source_url },
          ];
        }),
      ];
      reply.header('content-type', 'text/calendar; charset=utf-8');
      reply.header('content-disposition', 'attachment; filename="tvoqtfakul-srokove.ics"');
      return buildIcs('Твоят факултет: кандидатстудентски срокове', events);
    },
  );
}
