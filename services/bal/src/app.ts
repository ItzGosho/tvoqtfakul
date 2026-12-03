/**
 * REST API на микроуслугата за бал.
 *  - /v1/*       публично, само четене, с лимит на заявките (повече с API ключ);
 *  - /internal/* само за основното API (заглавка x-internal-token): редакция на формули
 *                и импорт на минимуми от админ панела.
 * Документация (OpenAPI): GET /docs
 */
import { timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { collectVars, evaluate, invert, maxPossible, parse, ParseError, round2, type Grades } from './dsl/index.js';
import { defaultDataDir, loadCatalog, loadUniversities, type Catalog, type Programme } from './data/catalog.js';
import { classify, thresholds, type Column, type Gender } from './data/classify.js';
import { backtest, type BacktestResult } from './data/backtest.js';
import { emptyOverrides, readOverrides, writeOverrides, type Overrides } from './data/overrides.js';

/** Предмети, които могат да са втори ДЗИ (с имена за интерфейса). */
export const SECOND_DZI_SUBJECTS: Record<string, string> = {
  ENG: 'Английски език',
  GER: 'Немски език',
  FRA: 'Френски език',
  ESP: 'Испански език',
  ITA: 'Италиански език',
  RUS: 'Руски език',
  MATH: 'Математика',
  BIO: 'Биология и здравно образование',
  CHEM: 'Химия и опазване на околната среда',
  PHYS: 'Физика и астрономия',
  HIST: 'История и цивилизации',
  GEO: 'География и икономика',
  PHIL: 'Философия',
  INF: 'Информатика',
  IT: 'Информационни технологии',
};

const gradesSchema = {
  type: 'object',
  description: 'Оценки: ключ "DZI:BEL", "DZI2:ENG", "DIP:MATH", "DIP:AVG", "EXAM:KSI_MATH" → 2.00–6.00',
  propertyNames: { pattern: '^(DZI|DZI2|DIP|EXAM):[A-Z][A-Z_0-9]*$' },
  additionalProperties: { type: 'number', minimum: 2, maximum: 6 },
} as const;
const genderSchema = { type: 'string', enum: ['m', 'f'] } as const;

export interface AppOptions {
  dataDir?: string;
  /** Файл с промените от админ панела; без него редакцията е изключена. */
  overridesFile?: string;
  /** Токен за /internal/*; без него вътрешните крайни точки не съществуват. */
  internalToken?: string;
  logger?: boolean;
  rateLimitMax?: number;
  apiKeys?: string[];
}

interface State {
  catalog: Catalog;
  overrides: Overrides;
  accuracy: BacktestResult;
  margin: number;
  usable: Programme[];
}

export async function buildApp(opts: AppOptions = {}): Promise<FastifyInstance> {
  const dataDir = opts.dataDir ?? defaultDataDir();
  const load = (overrides: Overrides): State => {
    const catalog = loadCatalog(dataDir, overrides);
    const accuracy = backtest(catalog.programmes);
    return { catalog, overrides, accuracy, margin: accuracy.mae, usable: catalog.programmes.filter((p) => p.ast) };
  };
  let state = load(opts.overridesFile ? readOverrides(opts.overridesFile) : emptyOverrides());
  const apiKeys = new Set(opts.apiKeys ?? []);

  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 1024 * 1024 });
  await app.register(cors, { origin: true });
  await app.register(rateLimit, {
    max: (req) => {
      const key = req.headers['x-api-key'];
      const base = opts.rateLimitMax ?? 120;
      return typeof key === 'string' && apiKeys.has(key) ? base * 10 : base;
    },
    timeWindow: '1 minute',
    allowList: (req) => isInternal(req),
  });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Твоят факултет – услуга за бал',
        description: 'Изчисляване на кандидатстудентски бал, класификация и обръщане за 8 български университета.',
        version: '0.2.0',
        license: { name: 'GPL-3.0', url: 'https://www.gnu.org/licenses/gpl-3.0.html' },
      },
    },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  function isInternal(req: FastifyRequest): boolean {
    const got = req.headers['x-internal-token'];
    if (!opts.internalToken || typeof got !== 'string') return false;
    const a = Buffer.from(got);
    const b = Buffer.from(opts.internalToken);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  const summary = (p: Programme) => ({
    id: p.id,
    uni: p.uni,
    name: p.name,
    faculty: p.faculty,
    form: p.form,
    year: p.year,
    directionCode: p.directionCode,
    maxBal: p.maxBal ?? p.computedMax,
    hasMinimums: p.minimums.length > 0,
    computable: p.ast !== null,
    edited: p.id in state.overrides.formulas,
  });

  const detail = (p: Programme) => ({
    ...summary(p),
    direction: p.direction,
    formulaText: p.formulaText,
    expr: p.expr,
    computedMax: p.computedMax,
    notes: p.notes,
    source: { url: p.sourceUrl, note: p.sourceNote },
    minimums: p.minimums,
    rejectedMinimums: p.rejectedMinimums,
    variables: p.ast ? [...collectVars(p.ast)] : [],
  });

  function assess(p: Programme, grades: Grades, gender?: Gender) {
    const r = evaluate(p.ast!, grades);
    if (r.value === null) return { programme: summary(p), bal: null, column: null, missing: r.missing };
    const bal = round2(r.value);
    const st = thresholds(p, false, gender);
    const paid = thresholds(p, true, gender);
    return {
      programme: summary(p),
      bal,
      column: classify(bal, st, state.margin) as Column,
      thresholds: st,
      paidIn: paid ? bal >= paid.round1 : null,
      gapToIn: st ? round2(st.round1 - bal) : null,
      breakdown: r.contributions.map((c) => ({ ...c, coef: round2(c.coef), points: round2(c.points) })),
    };
  }

  const notFound = (id: string) => ({ statusCode: 404, error: 'Not Found', message: `Няма специалност „${id}“` });

  app.get('/health', { schema: { hide: true } }, async () => ({
    ok: true,
    programmes: state.catalog.programmes.length,
  }));

  const universities = loadUniversities(dataDir);
  app.get('/v1/universities', { schema: { tags: ['каталог'] } }, async () =>
    Object.entries(universities).map(([code, name]) => ({
      code,
      name,
      programmes: state.catalog.programmes.filter((p) => p.uni === code).length,
      publishesMinimums: state.catalog.programmes.some((p) => p.uni === code && p.minimums.length > 0),
    })),
  );

  app.get<{ Querystring: { uni?: string; q?: string; direction?: string } }>(
    '/v1/programmes',
    {
      schema: {
        tags: ['каталог'],
        querystring: {
          type: 'object',
          properties: {
            uni: { type: 'string' },
            q: { type: 'string', maxLength: 100 },
            direction: {
              type: 'string',
              pattern: '^[0-9.,]{1,200}$',
              description: 'Кодове на направления, напр. 4.6,4.5',
            },
          },
        },
      },
    },
    async (req) => {
      const q = req.query.q?.toLocaleLowerCase('bg');
      const directions = req.query.direction?.split(',').filter(Boolean);
      return state.catalog.programmes
        .filter((p) => !req.query.uni || p.uni === req.query.uni)
        .filter((p) => !directions || (p.directionCode !== null && directions.includes(p.directionCode)))
        .filter((p) => !q || p.name.toLocaleLowerCase('bg').includes(q))
        .map(summary);
    },
  );

  app.get<{ Params: { id: string } }>('/v1/programmes/:id', { schema: { tags: ['каталог'] } }, async (req, reply) => {
    const p = state.catalog.byId.get(req.params.id);
    if (!p) return reply.code(404).send(notFound(req.params.id));
    return detail(p);
  });

  app.post<{ Body: { grades: Grades; gender?: Gender; unis?: string[] } }>(
    '/v1/match',
    {
      schema: {
        tags: ['изчисления'],
        description: 'Трите колони за всички специалности по въведените оценки.',
        body: {
          type: 'object',
          required: ['grades'],
          properties: {
            grades: gradesSchema,
            gender: genderSchema,
            unis: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
    async (req) => {
      const { grades, gender, unis } = req.body;
      const results = state.usable
        .filter((p) => !unis?.length || unis.includes(p.uni))
        .map((p) => assess(p, grades, gender));
      const by = (c: Column) =>
        results.filter((r) => r.column === c).sort((a, b) => (a.gapToIn ?? 0) - (b.gapToIn ?? 0));
      return {
        margin: state.margin,
        in: by('in'),
        close: by('close'),
        out: by('out'),
        unknown: by('unknown').sort((a, b) => (b.bal ?? 0) - (a.bal ?? 0)),
        notEligible: results.filter((r) => r.bal === null).map((r) => ({ programme: r.programme, missing: r.missing })),
      };
    },
  );

  app.post<{ Body: { grades: Grades; gender?: Gender; ids: string[] } }>(
    '/v1/evaluate-batch',
    {
      schema: {
        tags: ['изчисления'],
        description: 'Бал и колона за избран списък специалности (напр. целите на ученик).',
        body: {
          type: 'object',
          required: ['grades', 'ids'],
          properties: {
            grades: gradesSchema,
            gender: genderSchema,
            ids: { type: 'array', items: { type: 'string' }, maxItems: 50 },
          },
        },
      },
    },
    async (req) => ({
      margin: state.margin,
      results: req.body.ids.map((id) => {
        const p = state.catalog.byId.get(id);
        if (!p?.ast) return { id, error: 'unknown_or_not_computable' };
        return { id, ...assess(p, req.body.grades, req.body.gender) };
      }),
    }),
  );

  app.post<{ Params: { id: string }; Body: { grades: Grades; gender?: Gender } }>(
    '/v1/programmes/:id/evaluate',
    {
      schema: {
        tags: ['изчисления'],
        body: { type: 'object', required: ['grades'], properties: { grades: gradesSchema, gender: genderSchema } },
      },
    },
    async (req, reply) => {
      const p = state.catalog.byId.get(req.params.id);
      if (!p?.ast) return reply.code(404).send(notFound(req.params.id));
      return assess(p, req.body.grades, req.body.gender);
    },
  );

  app.post<{ Params: { id: string }; Body: { grades: Grades; gender?: Gender; target?: number } }>(
    '/v1/programmes/:id/invert',
    {
      schema: {
        tags: ['изчисления'],
        description: 'Каква оценка трябва по всеки ДЗИ/изпит, за да стигнеш целевия бал (по подразбиране: „Влизаш“).',
        body: {
          type: 'object',
          required: ['grades'],
          properties: { grades: gradesSchema, gender: genderSchema, target: { type: 'number', minimum: 0 } },
        },
      },
    },
    async (req, reply) => {
      const p = state.catalog.byId.get(req.params.id);
      if (!p?.ast) return reply.code(404).send(notFound(req.params.id));
      const target = req.body.target ?? thresholds(p, false, req.body.gender)?.round1;
      if (target === undefined)
        return reply
          .code(422)
          .send({ statusCode: 422, error: 'No target', message: 'Няма публикуван минимум; подай target.' });
      const open = [...collectVars(p.ast)].filter((k) => /^(DZI|DZI2|EXAM):/.test(k));
      const options = open
        .map((key) => ({ key, current: req.body.grades[key] ?? null, ...invert(p.ast!, req.body.grades, key, target) }))
        .filter((o) => o.status !== 'irrelevant' && o.status !== 'unreachable')
        .sort((a, b) => ('grade' in a ? a.grade : 9) - ('grade' in b ? b.grade : 9));
      return { target, options };
    },
  );

  app.post<{ Body: { grades: Grades; grade: number; gender?: Gender; targets?: string[] } }>(
    '/v1/second-dzi',
    {
      schema: {
        tags: ['изчисления'],
        description:
          'Сравнение на вторите ДЗИ: колко специалности приемат всеки предмет/ниво, в колко той вдига бала, кои твои цели губиш.',
        body: {
          type: 'object',
          required: ['grades', 'grade'],
          properties: {
            grades: gradesSchema,
            grade: { type: 'number', minimum: 3, maximum: 6 },
            gender: genderSchema,
            targets: { type: 'array', items: { type: 'string' }, maxItems: 50 },
          },
        },
      },
    },
    async (req) => {
      const { grade, gender, targets = [] } = req.body;
      // Основа: всичко без ДЗИ освен БЕЛ (вторият ДЗИ е това, което сравняваме).
      const base = Object.fromEntries(
        Object.entries(req.body.grades).filter(([k]) => !/^DZI2?:/.test(k) || k === 'DZI:BEL'),
      );
      // Бал без втори ДЗИ: за да видим къде вторият ДЗИ реално вдига бала, а не само „допуска“.
      const without = new Map(state.usable.map((p) => [p.id, evaluate(p.ast!, base).value]));
      const rows = [];
      for (const [code, name] of Object.entries(SECOND_DZI_SUBJECTS)) {
        for (const level of ['DZI', 'DZI2'] as const) {
          const g = { ...base, [`${level}:${code}`]: grade };
          let eligible = 0;
          let improves = 0;
          let inCount = 0;
          let close = 0;
          for (const p of state.usable) {
            const a = assess(p, g, gender);
            if (a.bal === null) continue;
            eligible++;
            const before = without.get(p.id);
            if (before === null || before === undefined || a.bal > round2(before)) improves++;
            if (a.column === 'in') inCount++;
            if (a.column === 'close') close++;
          }
          const lost = targets.filter((id) => {
            const p = state.catalog.byId.get(id);
            return p?.ast && evaluate(p.ast, g).value === null;
          });
          rows.push({ subject: code, name, level, eligible, improves, in: inCount, close, lostTargets: lost });
        }
      }
      return {
        total: state.usable.length,
        rows: rows.sort((a, b) => b.improves - a.improves || b.eligible - a.eligible),
      };
    },
  );

  app.post<{ Body: { expr: string; maxBal?: number } }>(
    '/v1/validate',
    {
      schema: {
        tags: ['администрация'],
        description: 'Проверка на формула преди запис: парсване + тест „всички 6.00 = максималния бал“.',
        body: {
          type: 'object',
          required: ['expr'],
          properties: { expr: { type: 'string', maxLength: 2000 }, maxBal: { type: 'number' } },
        },
      },
    },
    async (req) => validateExpr(req.body.expr, req.body.maxBal),
  );

  app.get('/v1/accuracy', { schema: { tags: ['каталог'] } }, async () => ({
    ...state.accuracy,
    model: 'прогноза = минимумът от 1-во класиране на предходната година (държавна поръчка, група „общо“)',
    usedAsMargin: state.margin,
  }));

  // ---------- Вътрешни крайни точки (само за основното API) ----------
  if (opts.internalToken) {
    app.register(async (internal) => {
      internal.addHook('onRequest', async (req, reply) => {
        if (!isInternal(req))
          return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'internal' });
      });

      const persist = (next: Overrides) => {
        if (!opts.overridesFile) throw new Error('overridesFile не е настроен');
        writeOverrides(opts.overridesFile, next);
        state = load(next);
      };

      internal.get('/internal/overrides', { schema: { hide: true } }, async () => state.overrides);

      internal.put<{
        Params: { id: string };
        Body: { expr: string; maxBal: number; year?: number; sourceUrl?: string; sourceNote?: string; notes?: string };
      }>(
        '/internal/programmes/:id',
        {
          schema: {
            hide: true,
            body: {
              type: 'object',
              required: ['expr', 'maxBal'],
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
          const p = state.catalog.byId.get(req.params.id);
          if (!p) return reply.code(404).send(notFound(req.params.id));
          const check = validateExpr(req.body.expr, req.body.maxBal);
          if (!check.ok)
            return reply.code(422).send({
              ...check,
              statusCode: 422,
              error: 'Invalid formula',
              message: check.error ?? 'Максимумът при всички 6.00 не съвпада с maxBal',
            });
          const before = detail(p);
          persist({
            ...state.overrides,
            formulas: { ...state.overrides.formulas, [p.id]: { ...req.body, updatedAt: new Date().toISOString() } },
          });
          return { before, after: detail(state.catalog.byId.get(p.id)!) };
        },
      );

      internal.post<{
        Body: {
          rows: {
            programmeId: string;
            year: number;
            round: string;
            group: string;
            minBal: number;
            sourceUrl: string;
          }[];
        };
      }>(
        '/internal/minimums',
        {
          schema: {
            hide: true,
            body: {
              type: 'object',
              required: ['rows'],
              properties: {
                rows: {
                  type: 'array',
                  maxItems: 5000,
                  items: {
                    type: 'object',
                    required: ['programmeId', 'year', 'round', 'group', 'minBal', 'sourceUrl'],
                    additionalProperties: false,
                    properties: {
                      programmeId: { type: 'string' },
                      year: { type: 'integer', minimum: 2015, maximum: 2100 },
                      round: { type: 'string', maxLength: 10 },
                      group: { type: 'string', maxLength: 40 },
                      minBal: { type: 'number', minimum: 0, maximum: 100 },
                      sourceUrl: { type: 'string', pattern: '^https?://', maxLength: 1000 },
                    },
                  },
                },
              },
            },
          },
        },
        async (req, reply) => {
          const errors = req.body.rows.flatMap((r, i) => {
            const p = state.catalog.byId.get(r.programmeId);
            if (!p) return [{ row: i, error: `непозната специалност ${r.programmeId}` }];
            if (p.computedMax !== null && r.minBal > p.computedMax + 0.005)
              return [{ row: i, error: `минимум ${r.minBal} > максимума на формулата ${p.computedMax}` }];
            return [];
          });
          if (errors.length) return reply.code(422).send({ statusCode: 422, error: 'Invalid rows', errors });
          persist({ ...state.overrides, minimums: [...state.overrides.minimums, ...req.body.rows] });
          return { imported: req.body.rows.length };
        },
      );
    });
  }

  return app;
}

export function validateExpr(expr: string, maxBal?: number) {
  try {
    const ast = parse(expr);
    const computedMax = maxPossible(ast);
    return {
      ok: maxBal === undefined || Math.abs(computedMax - maxBal) < 0.005,
      computedMax,
      variables: [...collectVars(ast)],
      error: undefined as string | undefined,
      position: undefined as number | undefined,
    };
  } catch (e) {
    if (e instanceof ParseError)
      return { ok: false, computedMax: null, variables: [] as string[], error: e.message, position: e.position };
    throw e;
  }
}
