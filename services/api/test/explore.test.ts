import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, setup } from './helpers.js';
import { gradeKeyName, requirementsFromGroups } from '../src/lib/admission.js';
import { historyFrom } from '../src/lib/programme-info.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup()));
afterAll(async () => env.close());

const post = (url: string, payload: unknown) =>
  env.app.inject({ method: 'POST', url, payload: payload as object, headers: { 'x-requested-with': 'kurs' } });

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
    expect(c.universities.map((u: { code: string }) => u.code).sort()).toEqual(['IUV', 'TUV']);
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
    const c = await as(env.app, 'uchenik@kurs.test');
    const body = (await c.post('/api/recommendations', {})).json();
    expect(body.directions.map((d: { code: string }) => d.code)).toEqual(['4.6', '3.6']);
    expect(body.preferences.cities).toEqual(['sofia', 'plovdiv']);
    expect(['sofia', 'plovdiv']).toContain(body.universities[0].city.id);
  });

  it('предпочитанията се пазят в профила и се валидират', async () => {
    const c = await as(env.app, 'uchenik2@kurs.test');
    const prefs = { cities: ['varna'], needsDorm: true, workWhileStudying: false, abroad: null };
    expect((await c.put('/api/me/profile', { preferences: prefs })).json().preferences).toEqual(prefs);
    expect((await c.put('/api/me/profile', { preferences: { cities: ['<script>'] } })).statusCode).toBe(400);
  });
});
