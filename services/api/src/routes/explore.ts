/**
 * Откриване: от интересите към университети.
 *
 *   направления (от AI интервюто или избрани) → специалности в тях (услугата за бал)
 *   → групирани по университет → с бал по твоите оценки, град, общежитие, работа и учене
 *   → подредени според предпочитанията ти.
 *
 * Тук са и страниците „университет“, „град“ и „всичко за специалността“ (учебен план,
 * минали години, какво ти трябва за прием).
 */
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Ctx } from '../app.js';
import { profiles, type Preferences } from '../db/schema.js';
import { bgAdmission, type AdmissionStep } from '../lib/admission.js';
import { uniEvents } from '../lib/calendar.js';
import { directionByCode } from '../lib/data.js';
import { cityById, places, universityByCode, universityCard, type UniversityProfile } from '../lib/places.js';
import { curriculumFor, historyFrom } from '../lib/programme-info.js';
import { gradesSchema, preferencesSchema } from './me.js';

interface ProgrammeSummary {
  id: string;
  uni: string;
  name: string;
  faculty: string;
  form: string;
  directionCode: string | null;
  maxBal: number | null;
  hasMinimums: boolean;
  computable: boolean;
}

interface Assessment {
  id: string;
  error?: string;
  bal?: number | null;
  column?: 'in' | 'close' | 'out' | 'unknown' | null;
  gapToIn?: number | null;
  missing?: { anyOf: string[] }[];
}

const notFound = (reply: FastifyReply, message: string) =>
  reply.code(404).send({ statusCode: 404, error: 'Not Found', message });

/** Колко „тежи“ една специалност в подреждането според колоната ѝ. */
const COLUMN_WEIGHT = { in: 3, close: 2, unknown: 1, out: 0 } as const;

function admissionSteps(uni: string): AdmissionStep[] {
  const current = uniEvents(2027, [uni]);
  const events = current.length ? current : uniEvents(2026, [uni]);
  return events.map((e) => ({
    title: e.event,
    start: e.start,
    end: e.end,
    url: e.source_url,
    reference: !current.length,
  }));
}

export default async function exploreRoutes(app: FastifyInstance, { db, bal }: Ctx) {
  const tag = { tags: ['откриване'] };

  async function programmes(query: string) {
    return (await bal.call<ProgrammeSummary[]>('GET', `/v1/programmes${query}`)).body;
  }

  async function assess(ids: string[], grades: Record<string, number>, gender?: 'm' | 'f') {
    const out = new Map<string, Assessment>();
    for (let i = 0; i < ids.length; i += 50) {
      const r = await bal.call<{ results: Assessment[] }>('POST', '/v1/evaluate-batch', {
        grades,
        ...(gender && { gender }),
        ids: ids.slice(i, i + 50),
      });
      for (const a of r.body.results) out.set(a.id, a);
    }
    return out;
  }

  // ---------- Университети и градове ----------

  app.get(
    '/api/universities',
    { schema: { ...tag, description: 'Всички университети (България и чужбина).' } },
    async () => {
      const counts = (await bal.call<{ code: string; programmes: number }[]>('GET', '/v1/universities')).body;
      return places().universities.map((u) => ({
        ...universityCard(u),
        programmes: u.programmes?.length ?? counts.find((c) => c.code === u.code)?.programmes ?? 0,
      }));
    },
  );

  app.get<{ Params: { code: string } }>(
    '/api/universities/:code',
    {
      schema: {
        ...tag,
        description: 'Университет: град, общежития, работа и учене, специалности по направления, срокове.',
      },
    },
    async (req, reply) => {
      const u = universityByCode(req.params.code);
      if (!u) return notFound(reply, 'Няма такъв университет');
      const list: { id: string; name: string; form: string; directionCode: string | null }[] =
        u.country === 'BG'
          ? await programmes(`?uni=${encodeURIComponent(u.code)}`)
          : (u.programmes ?? []).map((p) => ({
              id: p.id,
              name: p.name,
              form: p.language,
              directionCode: p.directionCode,
            }));
      const groups = new Map<string, typeof list>();
      for (const p of list) groups.set(p.directionCode ?? '', [...(groups.get(p.directionCode ?? '') ?? []), p]);
      return {
        ...u,
        programmes: undefined,
        city: cityById(u.city) ?? { id: u.city, name: u.city },
        directions: [...groups.entries()]
          .map(([code, items]) => ({
            code: code || null,
            name: code ? (directionByCode(code)?.name ?? code) : 'Без посочено направление',
            programmes: items,
          }))
          .sort((a, b) => (a.code ?? '99').localeCompare(b.code ?? '99', 'en', { numeric: true })),
        calendar: u.country === 'BG' ? admissionSteps(u.code) : [],
      };
    },
  );

  app.get('/api/cities', { schema: { ...tag, description: 'Градовете с университети.' } }, async () =>
    places().cities.map((c) => ({
      id: c.id,
      name: c.name,
      universities: places()
        .universities.filter((u) => u.city === c.id)
        .map((u) => ({ code: u.code, name: u.name })),
    })),
  );

  app.get<{ Params: { id: string } }>(
    '/api/cities/:id',
    { schema: { ...tag, description: 'Град: разходи, работа за студенти, какво има да правиш.' } },
    async (req, reply) => {
      const c = cityById(req.params.id);
      if (!c) return notFound(reply, 'Няма такъв град');
      return {
        ...c,
        universities: places()
          .universities.filter((u) => u.city === c.id)
          .map(universityCard),
      };
    },
  );

  // ---------- Всичко за една специалност ----------

  app.get<{ Params: { id: string } }>(
    '/api/programmes/:id/overview',
    {
      schema: {
        ...tag,
        description:
          'Всичко за специалността на едно място: направление, университет, град, учебен план, минали години, какво ти трябва за прием.',
      },
    },
    async (req, reply) => {
      const abroad = places()
        .universities.flatMap((u) => (u.programmes ?? []).map((p) => ({ u, p })))
        .find(({ p }) => p.id === req.params.id);
      if (abroad) {
        return {
          programme: { id: abroad.p.id, name: abroad.p.name, uni: abroad.u.code, language: abroad.p.language },
          direction: directionByCode(abroad.p.directionCode) ?? null,
          university: universityCard(abroad.u),
          city: cityById(abroad.u.city) ?? null,
          curriculum: null,
          history: [],
          admission: abroad.p.admission,
        };
      }

      const r = await bal.call<{
        id: string;
        uni: string;
        name: string;
        directionCode: string | null;
        formulaText: string;
        expr: string | null;
        maxBal: number | null;
        computable: boolean;
        source: { url: string };
        minimums: { year: number; round: string; group: string; minBal: number; sourceUrl: string }[];
      }>('GET', `/v1/programmes/${encodeURIComponent(req.params.id)}`);
      if (r.status === 404) return notFound(reply, 'Няма такава специалност');
      const p = r.body;
      const groups = p.computable ? ((await assess([p.id], {})).get(p.id)?.missing ?? []) : [];
      const u = universityByCode(p.uni);
      return {
        programme: p,
        direction: p.directionCode ? (directionByCode(p.directionCode) ?? null) : null,
        university: u ? universityCard(u) : { code: p.uni, name: p.uni },
        city: u ? (cityById(u.city) ?? null) : null,
        curriculum: curriculumFor(p.uni, p.name),
        history: historyFrom(p.minimums),
        admission: bgAdmission({
          programme: p,
          groups,
          steps: admissionSteps(p.uni),
          admissionsUrl: u?.admissionsUrl ?? null,
        }),
      };
    },
  );

  // ---------- Препоръки ----------

  app.post<{
    Body: {
      directions?: string[];
      grades?: Record<string, number>;
      gender?: 'm' | 'f';
      preferences?: Preferences;
    };
  }>(
    '/api/recommendations',
    {
      schema: {
        ...tag,
        description:
          'Университети със специалности в подходящите направления. Без тяло за влязъл ученик: ползва резултата от AI интервюто, оценките и предпочитанията от профила.',
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            directions: {
              type: 'array',
              items: { type: 'string', pattern: '^[0-9]{1,2}\\.[0-9]{1,2}$' },
              maxItems: 10,
              uniqueItems: true,
            },
            grades: gradesSchema,
            gender: { type: 'string', enum: ['m', 'f'] },
            preferences: preferencesSchema,
          },
        },
      },
    },
    async (req, reply) => {
      const [profile] = req.user ? await db.select().from(profiles).where(eq(profiles.userId, req.user.id)) : [];
      const codes = req.body?.directions ?? profile?.fit?.directions.map((d) => d.code) ?? [];
      if (!codes.length)
        return reply.code(422).send({
          statusCode: 422,
          error: 'No directions',
          message: 'Избери поне едно направление или направи AI интервюто.',
        });
      const grades = req.body?.grades ?? profile?.grades ?? {};
      const gender = req.body?.gender ?? profile?.gender ?? undefined;
      const prefs: Preferences = req.body?.preferences ??
        profile?.preferences ?? { cities: [], needsDorm: null, workWhileStudying: null, abroad: null };
      const gradesUsed = Object.keys(grades).length > 0;

      const found = await programmes(`?direction=${codes.join(',')}`);
      const assessed = gradesUsed
        ? await assess(
            found.map((p) => p.id),
            grades,
            gender,
          )
        : new Map<string, Assessment>();

      const byUni = new Map<string, ProgrammeSummary[]>();
      for (const p of found) byUni.set(p.uni, [...(byUni.get(p.uni) ?? []), p]);

      const universities = [...byUni.entries()].map(([code, items]) => {
        const u: UniversityProfile = universityByCode(code) ?? {
          code,
          name: code,
          country: 'BG',
          city: '',
          website: null,
          admissionsUrl: null,
          dorms: null,
          workStudy: null,
          checkedAt: null,
        };
        const list = items.map((p) => {
          const a = assessed.get(p.id);
          return {
            id: p.id,
            name: p.name,
            form: p.form,
            directionCode: p.directionCode,
            bal: a?.bal ?? null,
            column: a?.column ?? null,
            gapToIn: a?.gapToIn ?? null,
            missing: a?.missing ?? [],
          };
        });
        const columns = { in: 0, close: 0, out: 0, unknown: 0, missingGrades: 0 };
        for (const p of list) {
          if (p.column) columns[p.column]++;
          else columns.missingGrades++;
        }
        const reasons: string[] = [];
        const warnings: string[] = [];
        let score = list.reduce((s, p) => s + (p.column ? COLUMN_WEIGHT[p.column] : 1), 0);
        if (prefs.cities.length) {
          if (prefs.cities.includes(u.city)) {
            score += 4;
            reasons.push('В град, който избра');
          } else warnings.push('Не е в градовете, които избра');
        }
        if (prefs.needsDorm) {
          if (u.dorms?.available) {
            score += 2;
            reasons.push('Има общежития');
          } else warnings.push(u.dorms?.available === false ? 'Няма собствени общежития' : 'Няма данни за общежития');
        }
        if (prefs.workWhileStudying) {
          const flexible = (u.workStudy?.forms ?? []).filter((f) => f !== 'редовна');
          if (flexible.length) {
            score += 1;
            reasons.push(`Има ${flexible.join(' и ')} форма`);
          }
        }
        if (columns.in) reasons.push(`Влизаш в ${columns.in} от специалностите`);
        return {
          ...universityCard(u),
          programmes: list.sort(
            (a, b) => (b.column ? COLUMN_WEIGHT[b.column] : 1) - (a.column ? COLUMN_WEIGHT[a.column] : 1),
          ),
          columns,
          reasons,
          warnings,
          score,
        };
      });

      const abroad = places()
        .universities.filter((u) => u.country !== 'BG' && prefs.abroad !== false)
        .map((u) => ({
          ...universityCard(u),
          programmes: (u.programmes ?? []).filter((p) => codes.includes(p.directionCode)),
        }))
        .filter((u) => u.programmes.length);

      return {
        directions: codes.map((c) => ({ code: c, name: directionByCode(c)?.name ?? c })),
        preferences: prefs,
        gradesUsed,
        universities: universities.sort((a, b) => b.score - a.score),
        abroad,
        note: 'Прогноза по миналогодишни минимуми, не гаранция за прием.',
      };
    },
  );
}
