import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { parseGrade, safeUrl } from './format';
import { asMatch } from '../components/results';
import type { Assessment } from './types';
afterEach(() => vi.unstubAllGlobals());
describe('Bulgarian grades', () => {
  it('accepts comma decimals and rejects invalid grades', () => {
    expect(parseGrade(' 5,75 ')).toBe(5.75);
    expect(parseGrade('2')).toBe(2);
    expect(parseGrade('6.00')).toBe(6);
    for (const value of ['', ' ', '1,99', '6,01', 'NaN', '5,5,5']) expect(parseGrade(value)).toBeNull();
  });
  it('keeps unknown and missing results separate from rejection', () => {
    const results = [
      { programme: { id: 'missing' }, column: null, bal: null },
      { programme: { id: 'unknown' }, column: 'unknown', bal: 22 },
      { programme: { id: 'close' }, column: 'close', bal: 20 },
    ] as Assessment[];
    const match = asMatch(results, 2);
    expect(match.out).toHaveLength(0);
    expect(match.unknown).toHaveLength(1);
    expect(match.notEligible).toHaveLength(1);
    expect(match.close).toHaveLength(1);
  });
});
describe('API contract', () => {
  it('includes CSRF for every write and sends JSON', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }))));
    vi.stubGlobal('fetch', fetch);
    for (const method of ['POST', 'PUT', 'DELETE'] as const) {
      await api(method, '/api/me/profile', { grades: { 'DZI:BEL': 5.5 } });
      expect(fetch).toHaveBeenLastCalledWith(
        '/api/me/profile',
        expect.objectContaining({
          method,
          headers: expect.objectContaining({ 'x-requested-with': 'tvoqtfakul', 'content-type': 'application/json' }),
          body: JSON.stringify({ grades: { 'DZI:BEL': 5.5 } }),
        }),
      );
    }
  });
  it('preserves Bulgarian API errors and fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: 'Невалидна оценка', fields: [{ field: 'grades', problem: 'invalid' }] }),
            { status: 422 },
          ),
        ),
    );
    await expect(api('PUT', '/api/me/profile', {})).rejects.toMatchObject({
      status: 422,
      message: 'Невалидна оценка',
      body: { fields: [{ field: 'grades', problem: 'invalid' }] },
    });
  });
  it('handles empty 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    expect(await api('DELETE', '/api/me')).toBeNull();
  });
  it('accepts only HTTP(S) source links', () => {
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,x')).toBeUndefined();
    expect(safeUrl('https://example.org/source')).toBe('https://example.org/source');
  });
});

describe('Discovery and overview contracts against the real API', () => {
  it('connects guest answers, scored programmes and saved next steps', async () => {
    // Runtime-only fixture: the browser application does not compile the backend test project.
    const fixturePath = new URL('../../../../services/api/test/helpers.ts', import.meta.url).href;
    const { setup, PASSWORD } = await import(fixturePath);
    const fixture = await setup();
    try {
      const questions = (await fixture.app.inject('/api/discover/questions')).json();
      expect(questions.questions).toHaveLength(8);
      expect(questions.questions[0]).toMatchObject({ id: 'interests', type: 'multi', max: 3, optional: false });
      const answers = { interests: ['tech'], cities: ['sofia'], needsDorm: 'yes' };
      const grades = { 'DIP:AVG': 5.8, 'DZI:BEL': 5.5 };
      const write = (url: string, payload: object, cookie?: string) =>
        fixture.app.inject({
          method: 'POST',
          url,
          payload,
          headers: { 'x-requested-with': 'tvoqtfakul', ...(cookie && { cookie }) },
        });
      const discovery = (await write('/api/discover', answers)).json();
      expect(discovery.saved).toBe(false);
      expect(discovery.gradesUsed).toBe(false);
      expect(discovery.directions[0].why).toEqual(expect.any(String));
      expect(discovery.directions[0].programmes.length).toBeGreaterThan(0);
      expect(discovery.universities[0]).toMatchObject({
        code: expect.any(String),
        city: { id: expect.any(String) },
        programmes: expect.any(Array),
        columns: { unknown: expect.any(Number) },
      });
      const recommendations = (await write('/api/recommendations', { directions: ['3.6'], grades })).json();
      expect(recommendations.gradesUsed).toBe(true);
      expect(recommendations.universities.length).toBeGreaterThan(0);
      const law = (await write('/api/programmes/su-pravo-redovna/overview', { grades })).json();
      expect(law.you).toMatchObject({ bal: 22.3, column: 'close', gapToIn: 1.37 });
      expect(law.you.breakdown[0].name).toEqual(expect.any(String));
      expect(law.you.need).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'DZI:BEL', grade: 5.96 })]));
      expect(law.history[0]).toHaveProperty('firstRoundMin');
      expect(law.admission.steps).toBeInstanceOf(Array);
      const uni = (await fixture.app.inject('/api/universities/SU')).json();
      expect(uni.directions[0].programmes[0]).toHaveProperty('id');
      expect(uni.city.id).toBe('sofia');
      const city = (await fixture.app.inject('/api/cities/sofia')).json();
      expect(city.costs.rentRoomEur.sourceUrl).toMatch(/^https:/);
      const registration = await write('/api/auth/register', {
        name: 'Нов ученик',
        email: 'new-journey@tvoqtfakul.test',
        password: PASSWORD,
      });
      expect(registration.statusCode).toBe(201);
      const guestCookie = `tvoqtfakul_session=${registration.cookies.find((c: { name: string; value: string }) => c.name === 'tvoqtfakul_session')!.value}`;
      const profileSave = await fixture.app.inject({
        method: 'PUT',
        url: '/api/me/profile',
        headers: { cookie: guestCookie, 'x-requested-with': 'tvoqtfakul' },
        payload: { grades, targets: ['su-pravo-redovna'] },
      });
      expect(profileSave.statusCode).toBe(200);
      expect((await write('/api/discover', { ...answers, grades }, guestCookie)).json().saved).toBe(true);
      const newDashboard = (
        await fixture.app.inject({ url: '/api/me/overview', headers: { cookie: guestCookie } })
      ).json();
      expect(newDashboard.profile.targets).toContain('su-pravo-redovna');
      expect(newDashboard.profile.grades).toEqual(grades);
      expect(newDashboard.next).toBe('secondDzi');
      const auth = await write('/api/auth/login', { email: 'uchenik@tvoqtfakul.test', password: PASSWORD });
      const cookie = `tvoqtfakul_session=${auth.cookies.find((c: { name: string; value: string }) => c.name === 'tvoqtfakul_session')!.value}`;
      expect((await write('/api/discover', answers, cookie)).json().saved).toBe(true);
      const overview = (await fixture.app.inject({ url: '/api/me/overview', headers: { cookie } })).json();
      expect(overview.steps.map((s: { id: string }) => s.id)).toEqual(['direction', 'grades', 'targets', 'secondDzi']);
      expect(overview.steps[0].done).toBe(true);
      expect(['direction', 'grades', 'targets', 'secondDzi', 'prepare']).toContain(overview.next);
    } finally {
      await fixture.close();
    }
  }, 30000);
});
