import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, Client, setup } from './helpers.js';
import { gradeKeyName, requirementsFromGroups } from '../src/lib/admission.js';
import { historyFrom } from '../src/lib/programme-info.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup()));
afterAll(async () => env.close());

const post = (url: string, payload: unknown) =>
  env.app.inject({ method: 'POST', url, payload: payload as object, headers: { 'x-requested-with': 'tvoqtfakul' } });

describe('изисквания за прием (общ формат за България и чужбина)', () => {
  it('имена на оценките на човешки език', () => {
    expect(gradeKeyName('DZI:MATH')).toBe('ДЗИ по математика');
    expect(gradeKeyName('DZI2:ENG')).toBe('ДЗИ по английски език (профилирана подготовка)');
    expect(gradeKeyName('DIP:AVG')).toBe('общ успех от дипломата');
    expect(gradeKeyName('EXAM:KSI_MATH')).toBe('изпит по математика');
  });

  it('групите от формулата стават изисквания „едно от…“', () => {
    const r = requirementsFromGroups([{ anyOf: ['DZI:BEL'] }, { anyOf: ['DZI:MATH', 'EXAM:MATH'] }]);
    expect(r[0]).toMatchObject({ kind: 'dzi', title: 'ДЗИ по български език и литература' });
    expect(r[1]).toMatchObject({ kind: 'choice', keys: ['DZI:MATH', 'EXAM:MATH'] });
    expect(r[1]!.title).toMatch(/^Едно от: ДЗИ по математика, изпит по математика$/);
  });

  it('минали години: минимум от 1-во класиране и платено', () => {
    const h = historyFrom([
      { year: 2025, round: '1', group: 'мъже', minBal: 20, sourceUrl: 'u' },
      { year: 2025, round: '1', group: 'жени', minBal: 21, sourceUrl: 'u' },
      { year: 2025, round: '1', group: 'платено', minBal: 18, sourceUrl: 'u' },
      { year: 2024, round: '2', group: 'общо', minBal: 19, sourceUrl: 'u' },
    ]);
    expect(h[0]).toMatchObject({ year: 2025, firstRoundMin: 20, paidMin: 18 });
    expect(h[1]).toMatchObject({ year: 2024, firstRoundMin: null, rounds: ['2'] });
  });

  it('минали години: всички години, от най-новата към най-старата', () => {
    const h = historyFrom([
      { year: 2022, round: '1', group: 'общо', minBal: 30, sourceUrl: 'a' },
      { year: 2026, round: '1', group: 'общо', minBal: 28, sourceUrl: 'b' },
      { year: 2024, round: '1', group: 'общо', minBal: 25, sourceUrl: 'c' },
      { year: 2023, round: '1', group: 'общо', minBal: 26, sourceUrl: 'd' },
    ]);
    expect(h.map((x) => x.year)).toEqual([2026, 2024, 2023, 2022]);
    expect(h.map((x) => x.sourceUrl)).toEqual(['b', 'c', 'd', 'a']);
  });
});

describe('специалност с минимуми за няколко години', () => {
  it('Психология (ПУ): историята е 2026–2022, прогнозата е по 2026', async () => {
    const r = await post('/api/programmes/pu-psihologiya-redovna/overview', {
      grades: { 'DZI:BEL': 5, 'DZI:BIO': 5.5 },
    });
    expect(r.statusCode).toBe(200);
    const o = r.json();
    expect(o.history.map((x: { year: number }) => x.year)).toEqual([2026, 2025, 2024, 2023, 2022]);
    expect(o.history.every((x: { sourceUrl: string }) => x.sourceUrl.startsWith('https://uni-plovdiv.bg/'))).toBe(true);
    expect(o.you.thresholds.year).toBe(2026);
  });
});

describe('всичко за една специалност', () => {
  it('Право (СУ): направление, университет, град, учебен план, минали години, прием', async () => {
    const r = await env.app.inject('/api/programmes/su-pravo-redovna/overview');
    expect(r.statusCode).toBe(200);
    const o = r.json();
    expect(o.direction).toMatchObject({ code: '3.6', name: 'Право' });
    expect(o.university).toMatchObject({ code: 'SU', city: { id: 'sofia' } });
    expect(o.curriculum.subjectsYear1.length).toBeGreaterThan(5);
    expect(o.history[0].year).toBeGreaterThanOrEqual(2025);
    expect(o.admission).toMatchObject({ country: 'BG', system: 'bg-bal' });
    expect(o.admission.requirements.map((x: { title: string }) => x.title)).toContain(
      'ДЗИ по български език и литература',
    );
    expect(o.admission.steps.length).toBeGreaterThan(0);
  });

  it('непозната специалност → 404', async () => {
    expect((await env.app.inject('/api/programmes/nyama-takava/overview')).statusCode).toBe(404);
  });
});

describe('университети и градове', () => {
  it('списък с град и общежития', async () => {
    const list = (await env.app.inject('/api/universities')).json();
    expect(list.length).toBeGreaterThanOrEqual(8);
    const su = list.find((u: { code: string }) => u.code === 'SU');
    expect(su).toMatchObject({ country: 'BG', city: { id: 'sofia' }, programmes: 127 });
  });

  it('университет: специалностите са групирани по направления', async () => {
    const u = (await env.app.inject('/api/universities/PU')).json();
    expect(u.city.id).toBe('plovdiv');
    const total = u.directions.reduce((s: number, d: { programmes: unknown[] }) => s + d.programmes.length, 0);
    expect(total).toBe(107);
    expect((await env.app.inject('/api/universities/XX')).statusCode).toBe(404);
  });

  it('град с университетите в него', async () => {
    const c = (await env.app.inject('/api/cities/varna')).json();
    expect(c.name).toBe('Варна');
    expect(c.universities.map((u: { code: string }) => u.code).sort()).toEqual(['IUV', 'MUV', 'TUV']);
  });

  it('направление → университети със специалности в него', async () => {
    const d = (await env.app.inject('/api/directions/3.6')).json();
    expect(d.universities.map((u: { code: string }) => u.code)).toEqual(expect.arrayContaining(['SU', 'PU', 'UNWE']));
  });
});

describe('препоръки: интереси → университети', () => {
  it('без направления и без интервю → 422', async () => {
    expect((await post('/api/recommendations', {})).statusCode).toBe(422);
  });

  it('гост: направление + оценки → университети с колони', async () => {
    const r = await post('/api/recommendations', {
      directions: ['3.6'],
      grades: { 'DZI:BEL': 5.5, 'DIP:AVG': 5.8 },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.gradesUsed).toBe(true);
    const su = body.universities.find((u: { code: string }) => u.code === 'SU');
    expect(su.programmes.find((p: { id: string }) => p.id === 'su-pravo-redovna')).toMatchObject({ bal: 22.3 });
  });

  it('предпочитан град излиза първи и има причина', async () => {
    const body = (
      await post('/api/recommendations', {
        directions: ['3.6'],
        preferences: { cities: ['plovdiv'], needsDorm: null, workWhileStudying: null, abroad: null },
      })
    ).json();
    expect(body.universities[0].code).toBe('PU');
    expect(body.universities[0].reasons).toContain('В град, който избра');
    expect(body.universities.find((u: { code: string }) => u.code === 'SU').warnings).toContain(
      'Не е в градовете, които избра',
    );
  });

  it('влязъл ученик: ползва AI резултата и предпочитанията от профила', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const body = (await c.post('/api/recommendations', {})).json();
    expect(body.directions.map((d: { code: string }) => d.code)).toEqual(['4.6', '3.6']);
    expect(body.preferences.cities).toEqual(['sofia', 'plovdiv']);
    expect(['sofia', 'plovdiv']).toContain(body.universities[0].city.id);
  });

  it('предпочитанията се пазят в профила и се валидират', async () => {
    const c = await as(env.app, 'uchenik2@tvoqtfakul.test');
    const prefs = { cities: ['varna'], needsDorm: true, workWhileStudying: false, abroad: null };
    expect((await c.put('/api/me/profile', { preferences: prefs })).json().preferences).toEqual(prefs);
    expect((await c.put('/api/me/profile', { preferences: { cities: ['<script>'] } })).statusCode).toBe(400);
  });
});

describe('честно подреждане на университетите', () => {
  it('голям университет не печели само с броя специалности', async () => {
    const r = await post('/api/recommendations', {
      directions: ['3.8'],
      grades: { 'DIP:AVG': 5.8, 'DZI:BEL': 5.5 },
    });
    expect(r.statusCode).toBe(200);
    const unis = r.json().universities as { code: string; score: number; programmes: unknown[] }[];
    // Точките без предпочитания са най-много 3 специалности × 3 + 1 направление.
    for (const u of unis) expect(u.score).toBeLessThanOrEqual(10);
  });
});

describe('бърз тест „Открий посока“', () => {
  it('въпросите са без точките за направленията', async () => {
    const q = (await env.app.inject('/api/discover/questions')).json().questions;
    expect(q.map((x: { id: string }) => x.id)).toEqual([
      'interests',
      'subjects',
      'workStyle',
      'practice',
      'studyYears',
      'cities',
      'needsDorm',
      'workWhileStudying',
    ]);
    expect(q[0].options[0]).toEqual({ id: 'tech', label: 'Програмиране и компютри' });
  });

  it('гост: направления с обяснение и веднага университети', async () => {
    const r = await post('/api/discover', {
      interests: ['tech', 'math'],
      subjects: ['MATH'],
      cities: ['sofia'],
      needsDorm: 'yes',
    });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.directions[0]).toMatchObject({ code: '4.6' });
    expect(b.directions[0].why).toMatch(/^Защото те интересува „програмиране и компютри“/);
    expect(b.preferences).toEqual({ cities: ['sofia'], needsDorm: true, workWhileStudying: null, abroad: null });
    expect(b.universities[0].city.id).toBe('sofia');
    expect(b.saved).toBe(false);
    // Под всяко направление: до 3 специалности, първо от избрания град; чужбина – „ще бъде добавено“.
    for (const d of b.directions) {
      expect(d.programmes.length).toBeGreaterThan(0);
      expect(d.programmes.length).toBeLessThanOrEqual(3);
    }
    expect(b.directions[0].programmes[0].city.id).toBe('sofia');
    expect(b.abroad).toEqual([]);
    expect(b.abroadNote).toContain('ще бъде добавено');
  });

  it('препоръчва само направления със специалности; дългото следване се сваля надолу с предупреждение', async () => {
    const available = new Set<string>(
      (await env.app.inject('/api/directions'))
        .json()
        .directions.filter((d: { hasProgrammes: boolean }) => d.hasProgrammes)
        .map((d: { code: string }) => d.code),
    );
    expect(available.size).toBe(49);
    const all = (await post('/api/discover', { interests: ['medicine', 'people', 'history'] })).json();
    expect(all.directions.every((d: { code: string }) => available.has(d.code))).toBe(true);
    expect(all.directions[0].code).toBe('7.1');
    const short = (await post('/api/discover', { interests: ['medicine', 'people'], studyYears: '4' })).json();
    expect(short.directions[0].code).not.toBe('7.1');
    const med = short.directions.find((d: { code: string }) => d.code === '7.1');
    if (med) expect(med.warning).toBe('Учи се поне 6 години, а ти избра до 4.');
  });

  it('„С какво би искал да работиш“: до 3 отговора, старият единичен също се приема', async () => {
    const q = (await env.app.inject('/api/discover/questions')).json().questions;
    expect(q.find((x: { id: string }) => x.id === 'workStyle')).toMatchObject({ type: 'multi', max: 3 });
    const one = (await post('/api/discover', { interests: ['tech'], workStyle: 'people' })).json();
    const many = (await post('/api/discover', { interests: ['tech'], workStyle: ['people', 'data', 'words'] })).json();
    expect(one.directions.length).toBeGreaterThan(0);
    expect(many.directions.map((d: { why: string }) => d.why).join(' ')).toMatch(/искаш да работиш/);
    expect(
      (await post('/api/discover', { interests: ['tech'], workStyle: ['people', 'data', 'words', 'tech'] })).statusCode,
    ).toBe(400);
    expect((await post('/api/discover', { interests: ['tech'], workStyle: ['magic'] })).statusCode).toBe(400);
  });

  it('избран град: първо специалностите там, а когато няма — казва го и показва другите градове', async () => {
    const r = (await post('/api/discover', { interests: ['tech', 'people', 'medicine'], cities: ['varna'] })).json();
    for (const d of r.directions) {
      expect(d.chosenCities).toEqual(['Варна']);
      const flags = d.programmes.map((p: { inChosenCity: boolean }) => p.inChosenCity);
      // Избраните са най-отгоре: след първия „друг град“ няма повече от избрания.
      expect(flags.indexOf(false) === -1 || !flags.slice(flags.indexOf(false)).includes(true)).toBe(true);
      expect(flags.filter(Boolean).length).toBe(Math.min(3, d.inChosenCities));
    }
    const none = (await post('/api/discover', { interests: ['tech'] })).json();
    expect(none.directions[0]).toMatchObject({ chosenCities: null, inChosenCities: null });
    expect(none.directions[0].programmes[0].inChosenCity).toBeNull();
  });

  it('„Английски език“ и „БЕЛ“ водят към Филология, но първо излиза точно избраното, другите са под него', async () => {
    type Pick = { name: string; forYou?: boolean };
    const philology = async (subjects: string[]) => {
      const r = (await post('/api/discover', { interests: ['writing'], subjects })).json();
      return r.directions.find((d: { code: string }) => d.code === '2.1');
    };
    const firstThenRest = (list: Pick[]) => {
      const flags = list.map((p) => p.forYou);
      return flags.indexOf(false) === -1 || !flags.slice(flags.indexOf(false)).includes(true);
    };

    const eng = await philology(['ENG']);
    expect(eng.focus).toMatchObject({ label: 'английски език' });
    expect(eng.focus.found).toBeGreaterThan(0);
    expect(eng.programmes[0]).toMatchObject({ forYou: true });
    expect(eng.programmes[0].name).toMatch(/англ/i);
    expect(eng.programmes.some((p: Pick) => !p.forYou)).toBe(true); // „може също да ти харесат“
    expect(firstThenRest(eng.programmes)).toBe(true);
    for (const p of eng.programmes as Pick[])
      expect(p.forYou).toBe(/англ/i.test(p.name.replace(/\(на [а-я]+ език\)/giu, '')));

    const bel = await philology(['BEL']);
    expect(bel.focus).toMatchObject({ label: 'български език и литература' });
    expect(bel.programmes[0].name).toMatch(/българ/i);
    expect(bel.programmes.filter((p: Pick) => p.forYou).every((p: Pick) => /българ/i.test(p.name))).toBe(true);
    expect(firstThenRest(bel.programmes)).toBe(true);

    // Без уточнение (само „Писане, книги и езици“) няма разделяне.
    const plain = await philology([]);
    expect(plain.focus).toBeNull();
    expect(plain.programmes.every((p: Pick) => p.forYou === undefined)).toBe(true);
  });

  it('новите интереси водят към новите университети: полиция → Академията на МВР, спорт → НСА', async () => {
    const security = (await post('/api/discover', { interests: ['security'] })).json();
    expect(security.directions[0].code).toBe('9.1');
    expect(security.universities.map((u: { code: string }) => u.code)).toContain('AMVR');
    const sport = (await post('/api/discover', { interests: ['sport'] })).json();
    expect(sport.directions[0].code).toBe('7.6');
    expect(sport.universities.map((u: { code: string }) => u.code)).toContain('NSA');
    const farming = (await post('/api/discover', { interests: ['farming'], cities: ['plovdiv'] })).json();
    expect(farming.directions[0].code).toBe('6.1');
    expect(farming.directions[0].programmes[0].uni).toBe('AU');
  });

  it('непознат отговор → 400', async () => {
    expect((await post('/api/discover', { interests: ['magic'] })).statusCode).toBe(400);
    expect((await post('/api/discover', { interests: [] })).statusCode).toBe(400);
  });

  it('влязъл ученик: резултатът се пази в профила', async () => {
    const c = new Client(env.app);
    await c.post('/api/auth/register', {
      email: 'test-discover@tvoqtfakul.test',
      password: 'dobra-parola-1',
      name: 'Т',
    });
    const b = (await c.post('/api/discover', { interests: ['law'], workWhileStudying: 'yes' })).json();
    expect(b.saved).toBe(true);
    const p = (await c.get('/api/me/profile')).json();
    expect(p.fit).toMatchObject({ engine: 'quiz', directions: [{ code: '3.6' }, { code: '3.3' }] });
    expect(p.preferences.workWhileStudying).toBe(true);
    expect((await c.post('/api/recommendations', {})).json().directions[0].code).toBe('3.6');
  });
});

describe('специалност с твоите оценки', () => {
  it('бал, разбивка, колона и каква оценка ти трябва', async () => {
    const r = await post('/api/programmes/su-pravo-redovna/overview', { grades: { 'DIP:AVG': 5.8, 'DZI:BEL': 5.5 } });
    expect(r.statusCode).toBe(200);
    const you = r.json().you;
    expect(you).toMatchObject({ bal: 22.3, column: 'close', gapToIn: 1.37 });
    expect(you.breakdown[0]).toMatchObject({
      key: 'DZI:BEL',
      name: 'ДЗИ по български език и литература',
      points: 16.5,
    });
    expect(you.need).toEqual([
      { key: 'DZI:BEL', name: 'ДЗИ по български език и литература', current: 5.5, grade: 5.96 },
    ]);
  });

  it('без нужната оценка: няма бал, а какво липсва (не 500)', async () => {
    const r = await post('/api/programmes/su-informatika-redovna/overview', {
      grades: { 'DIP:AVG': 5.8, 'DZI:BEL': 5.5 },
    });
    expect(r.statusCode).toBe(200);
    const you = r.json().you;
    expect(you).toMatchObject({ bal: null, breakdown: [], need: [] });
    expect(you.missing.length).toBeGreaterThan(0);
  });

  it('без нужен изпит: бал няма, казва какво липсва, не гърми', async () => {
    const grades = { 'DIP:AVG': 5.5, 'DIP:BEL': 5.5, 'DZI:BEL': 5.5, 'DIP:MATH': 5.5, 'DZI:MATH': 5.5 };
    for (const id of ['mup-meditsina-redovna', 'mus-meditsina-redovna']) {
      const r = await post(`/api/programmes/${id}/overview`, { grades });
      expect(r.statusCode).toBe(200);
      const you = r.json().you;
      expect(you).toMatchObject({ bal: null, breakdown: [], gapToIn: null, thresholds: null });
      expect(you.missing.length).toBeGreaterThan(0);
      expect(you.missing[0].names.length).toBe(you.missing[0].anyOf.length);
    }
  });

  it('без оценки you е null', async () => {
    expect((await post('/api/programmes/su-pravo-redovna/overview', {})).json().you).toBeNull();
  });
});
