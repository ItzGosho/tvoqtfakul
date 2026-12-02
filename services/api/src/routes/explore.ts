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
import { bgAdmission, gradeKeyName, type AdmissionStep } from '../lib/admission.js';
import { uniEvents } from '../lib/calendar.js';
import { directionByCode } from '../lib/data.js';
import { cityById, places, universityByCode, universityCard, type UniversityProfile } from '../lib/places.js';
import { answersSchema, focusFor, preferencesFrom, QUESTIONS, scoreDirections, type Answers } from '../lib/discover.js';
import { curriculumFor, historyFrom } from '../lib/programme-info.js';
import { profileByCode } from '../lib/profiles.js';
import { admissionsContact, amenities } from '../lib/amenities.js';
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
/** Колко специалности от един университет влизат в точките (иначе големите университети винаги печелят). */
const TOP_PROGRAMMES = 3;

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

export default async function exploreRoutes(app: FastifyInstance, { db, bal, popularity }: Ctx) {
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

  /** Университети със специалности в направленията `codes`, с бал по оценките и подредени по предпочитанията. */
  async function recommend(
    codes: string[],
    grades: Record<string, number>,
    gender: 'm' | 'f' | undefined,
    prefs: Preferences,
  ) {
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
      // Честно сравнение между голям и малък университет: броим само най-добрите TOP_PROGRAMMES
      // специалности (не всички) и по 1 точка за всяко твое направление, което университетът предлага.
      const weightOf = (p: { column: keyof typeof COLUMN_WEIGHT | null }): number =>
        p.column ? COLUMN_WEIGHT[p.column] : 1;
      const best = list
        .map(weightOf)
        .sort((a, b) => b - a)
        .slice(0, TOP_PROGRAMMES);
      const covered = new Set(list.map((p) => p.directionCode)).size;
      let score = best.reduce((s, w) => s + w, 0) + covered;
      if (codes.length > 1 && covered > 1) reasons.push(`Предлага ${covered} от твоите направления`);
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
        programmes: list.sort((a, b) => weightOf(b) - weightOf(a)),
        columns,
        reasons,
        warnings,
        score,
      };
    });

    return {
      directions: codes.map((c) => ({ code: c, name: directionByCode(c)?.name ?? c })),
      preferences: prefs,
      gradesUsed,
      universities: universities.sort((a, b) => b.score - a.score),
      // Чужбина: ще бъде добавено (още нямаме проверени данни).
      abroad: [] as never[],
      abroadNote: 'Чужбина: ще бъде добавено. Все още нямаме проверени данни.',
      note: 'Прогноза по миналогодишни минимуми, не гаранция за прием.',
    };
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
        amenities: amenities(u.code),
        contact: u.country === 'BG' ? admissionsContact(u.code) : null,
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

  interface Evaluation {
    bal: number | null;
    column: 'in' | 'close' | 'out' | 'unknown' | null;
    gapToIn?: number | null;
    paidIn?: boolean;
    thresholds?: { year: number; round1: number; floor?: number } | null;
    breakdown?: { key: string; grade: number; coef: number; points: number }[];
    missing?: { anyOf: string[] }[];
  }

  /** Твоят бал за специалността и, ако не стига, каква оценка ти трябва за минимума. */
  async function yourResult(id: string, grades: Record<string, number>, gender?: 'm' | 'f') {
    const e = await bal.call<Evaluation>('POST', `/v1/programmes/${encodeURIComponent(id)}/evaluate`, {
      grades,
      ...(gender && { gender }),
    });
    if (e.status !== 200) return null;
    // Без нужна оценка (напр. изпит) bal връща само bal: null и missing, без разбивка и прагове.
    const { bal: score, column, gapToIn = null, paidIn, thresholds = null, breakdown = [], missing = [] } = e.body;
    let need: { key: string; name: string; current: number | null; grade: number }[] = [];
    if (score !== null && (column === 'close' || column === 'out')) {
      const inv = await bal.call<{
        options: { key: string; current: number | null; status: string; grade?: number }[];
      }>('POST', `/v1/programmes/${encodeURIComponent(id)}/invert`, { grades, ...(gender && { gender }) });
      if (inv.status === 200)
        need = inv.body.options
          .filter((o) => o.status === 'needed' && o.grade !== undefined)
          .map((o) => ({ key: o.key, name: gradeKeyName(o.key), current: o.current, grade: o.grade! }));
    }
    return {
      bal: score,
      column,
      gapToIn,
      paidIn: paidIn ?? null,
      thresholds,
      breakdown: breakdown.map((x) => ({ ...x, name: gradeKeyName(x.key) })),
      missing: missing.map((g) => ({ anyOf: g.anyOf, names: g.anyOf.map(gradeKeyName) })),
      need,
    };
  }

  async function programmeOverview(id: string, grades: Record<string, number>, gender?: 'm' | 'f') {
    const abroad = places()
      .universities.flatMap((u) => (u.programmes ?? []).map((p) => ({ u, p })))
      .find(({ p }) => p.id === id);
    if (abroad) {
      return {
        programme: { id: abroad.p.id, name: abroad.p.name, uni: abroad.u.code, language: abroad.p.language },
        direction: directionByCode(abroad.p.directionCode) ?? null,
        university: universityCard(abroad.u),
        city: cityById(abroad.u.city) ?? null,
        curriculum: null,
        history: [],
        admission: abroad.p.admission,
        you: null,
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
    }>('GET', `/v1/programmes/${encodeURIComponent(id)}`);
    if (r.status === 404) return null;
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
      you: p.computable && Object.keys(grades).length ? await yourResult(p.id, grades, gender) : null,
    };
  }

  const overviewDescription =
    'Всичко за специалността на едно място: направление, университет, град, учебен план, минали години, какво ти трябва за прием.';

  app.get<{ Params: { id: string } }>(
    '/api/programmes/:id/overview',
    { schema: { ...tag, description: overviewDescription } },
    async (req, reply) => (await programmeOverview(req.params.id, {})) ?? notFound(reply, 'Няма такава специалност'),
  );

  app.post<{ Params: { id: string }; Body: { grades?: Record<string, number>; gender?: 'm' | 'f' } | undefined }>(
    '/api/programmes/:id/overview',
    {
      schema: {
        ...tag,
        description: `${overviewDescription} С оценки (или от профила на влезлия ученик) добавя \`you\`: твоя бал, разбивка, колона и каква оценка ти трябва за минимума.`,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { grades: gradesSchema, gender: { type: 'string', enum: ['m', 'f'] } },
        },
      },
    },
    async (req, reply) => {
      const [profile] =
        req.user && !req.body?.grades ? await db.select().from(profiles).where(eq(profiles.userId, req.user.id)) : [];
      const grades = req.body?.grades ?? profile?.grades ?? {};
      const gender = req.body?.gender ?? profile?.gender ?? undefined;
      return (await programmeOverview(req.params.id, grades, gender)) ?? notFound(reply, 'Няма такава специалност');
    },
  );

  // ---------- Бърз тест „Открий посока“ (без вход, без AI) ----------

  app.get(
    '/api/discover/questions',
    {
      schema: {
        ...tag,
        description: 'Въпросите на бързия тест: интереси, силни предмети, стил на работа, град, общежитие, работа.',
      },
    },
    async () => ({
      questions: QUESTIONS.map((q) => ({ ...q, options: q.options.map(({ id, label }) => ({ id, label })) })),
    }),
  );

  app.post<{ Body: Answers & { grades?: Record<string, number>; gender?: 'm' | 'f' } }>(
    '/api/discover',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        ...tag,
        description:
          'Отговорите от бързия тест → направления с обяснение защо и веднага университетите за тях (като POST /api/recommendations). За влязъл ученик записва направленията и предпочитанията в профила.',
        body: {
          ...answersSchema,
          properties: {
            ...answersSchema.properties,
            grades: gradesSchema,
            gender: { type: 'string', enum: ['m', 'f'] },
          },
        },
      },
    },
    async (req) => {
      const { grades: bodyGrades, gender: bodyGender, ...answers } = req.body;
      const available = new Set((await programmes('')).map((p) => p.directionCode).filter((c): c is string => !!c));
      const scored = scoreDirections(answers, available);
      const prefs = preferencesFrom(answers);
      const directions = scored.map((d) => ({
        code: d.code,
        name: directionByCode(d.code)?.name ?? d.code,
        why: d.why,
        warning: d.warning,
        summary: profileByCode(d.code)?.summary ?? null,
      }));

      const [profile] = req.user ? await db.select().from(profiles).where(eq(profiles.userId, req.user.id)) : [];
      let saved = false;
      if (req.user?.role === 'student') {
        const fit = {
          directions: directions.map(({ code, name, why }) => ({ code, name, why })),
          summary: 'От бързия тест „Открий посока“.',
          engine: 'quiz' as const,
          at: new Date().toISOString(),
        };
        await db
          .insert(profiles)
          .values({ userId: req.user.id, fit, preferences: prefs })
          .onConflictDoUpdate({ target: profiles.userId, set: { fit, preferences: prefs, updatedAt: new Date() } });
        saved = true;
      }
      const grades = bodyGrades ?? profile?.grades ?? {};
      const gender = bodyGender ?? profile?.gender ?? undefined;
      const rec = await recommend(
        directions.map((d) => d.code),
        grades,
        gender,
        prefs,
      );
      // Под всяко направление: 2–3 специалности. Ред: в избраните градове → има описание (учебен план) → шанс.
      const all = rec.universities.flatMap((u) =>
        u.programmes.map((p) => ({ ...p, uni: u.code, uniName: u.name, city: u.city })),
      );
      const rank = (p: (typeof all)[number]) =>
        (prefs.cities.length && prefs.cities.includes(p.city.id) ? 100 : 0) +
        (curriculumFor(p.uni, p.name) ? 10 : 0) +
        (p.column ? COLUMN_WEIGHT[p.column] : 1);
      // Избраните градове (имената) — за да се каже ясно, когато в тях няма специалност от направлението.
      const chosenCities = prefs.cities.length ? prefs.cities.map((id) => cityById(id)?.name ?? id) : null;
      const inChosen = (p: (typeof all)[number]) => (chosenCities ? prefs.cities.includes(p.city.id) : null);
      const withProgrammes = directions.map((d) => {
        const list = all.filter((p) => p.directionCode === d.code).sort((x, y) => rank(y) - rank(x));
        const seen = new Set<string>();
        const unique = list.filter((p) => !seen.has(`${p.uni}:${p.name}`) && seen.add(`${p.uni}:${p.name}`));
        // Ако изборът иска точно определени специалности (напр. „Английски език“ → английска филология), те са
        // винаги най-отгоре (`forYou`); под тях до 2 други от направлението, които може също да са интересни.
        const focus = focusFor(answers, d.code);
        const forYou = (p: (typeof all)[number]) => focus.some((f) => f.test(p.name));
        const matching = focus.length ? unique.filter(forYou) : unique;
        const rest = focus.length ? unique.filter((p) => !forYou(p)) : [];
        const top = [...matching.slice(0, 3), ...rest.slice(0, matching.length ? 2 : 3)].map((p) => ({
          ...p,
          inChosenCity: inChosen(p),
          ...(focus.length ? { forYou: forYou(p) } : {}),
        }));
        return {
          ...d,
          // label: за какво са първите; found: колко такива има общо (0 → не се учи в нашите университети).
          focus: focus.length ? { label: focus.map((f) => f.label).join(' и '), found: matching.length } : null,
          programmes: top,
          more: Math.max(0, list.length - top.length),
          chosenCities,
          inChosenCities: chosenCities ? unique.filter((p) => inChosen(p)).length : null,
        };
      });
      void popularity.bump(
        withProgrammes.slice(0, 3).map((d) => d.code),
        req.ip,
      );
      return { ...rec, directions: withProgrammes, saved };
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
      return recommend(codes, grades, gender, prefs);
    },
  );
}
