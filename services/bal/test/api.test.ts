import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp({ rateLimitMax: 1000 });
});
afterAll(() => app.close());

const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as object });

describe('bal REST API', () => {
  it('GET /health', async () => {
    const r = await app.inject('/health');
    expect(r.statusCode).toBe(200);
    expect(r.json().ok).toBe(true);
  });

  it('GET /v1/universities lists every university in the data (25) and who publishes minimums', async () => {
    const list = (await app.inject('/v1/universities')).json() as {
      code: string;
      programmes: number;
      publishesMinimums: boolean;
    }[];
    expect(list).toHaveLength(25);
    // Всеки университет от данните има специалности в каталога (иначе списъкът и каталогът са се разминали).
    expect(list.filter((u) => u.programmes === 0).map((u) => u.code)).toEqual([]);
    expect(list.find((u) => u.code === 'SU')?.publishesMinimums).toBe(true);
    expect(list.find((u) => u.code === 'UNWE')?.publishesMinimums).toBe(false);
  });

  it('GET /v1/programmes/:id returns formula and source; 404 for unknown', async () => {
    const ok = (await app.inject('/v1/programmes/su-pravo-redovna')).json();
    expect(ok.expr).toBe('3*DZI(BEL) + DIP_AVG');
    expect(ok.source.url).toMatch(/^https:/);
    expect((await app.inject('/v1/programmes/nope')).statusCode).toBe(404);
  });

  it('POST /v1/match splits programmes into columns', async () => {
    const r = await post('/v1/match', { grades: { 'DZI:BEL': 5.5, 'DIP:AVG': 5.5, 'DZI:MATH': 5 } });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    const total = ['in', 'close', 'out', 'unknown', 'notEligible'].reduce((s, k) => s + body[k].length, 0);
    expect(total).toBeGreaterThanOrEqual(400);
    expect(body.margin).toBeGreaterThan(0);
  });

  it('POST /v1/match rejects grades out of range and bad keys', async () => {
    expect((await post('/v1/match', { grades: { 'DZI:BEL': 7 } })).statusCode).toBe(400);
    expect((await post('/v1/match', { grades: { bel: 5 } })).statusCode).toBe(400);
  });

  it('POST /v1/programmes/:id/invert says what ДЗИ БЕЛ grade gets you into СУ Право', async () => {
    const r = (
      await post('/v1/programmes/su-pravo-redovna/invert', { grades: { 'DIP:AVG': 5.8 }, gender: 'f' })
    ).json();
    expect(r.target).toBeGreaterThan(20);
    const bel = r.options.find((o: { key: string }) => o.key === 'DZI:BEL');
    expect(bel.status).toBe('needed');
    expect(3 * bel.grade + 5.8).toBeGreaterThanOrEqual(r.target);
    expect(3 * (bel.grade - 0.01) + 5.8).toBeLessThan(r.target);
  });

  it('POST /v1/second-dzi compares subjects and reports lost targets', async () => {
    const r = (
      await post('/v1/second-dzi', {
        grades: { 'DZI:BEL': 5, 'DIP:AVG': 5.5, 'DIP:MATH': 5 },
        grade: 5,
        targets: ['su-kompyutarni-nauki-redovna'],
      })
    ).json();
    const eng = r.rows.find((x: { subject: string; level: string }) => x.subject === 'ENG' && x.level === 'DZI');
    const math = r.rows.find((x: { subject: string; level: string }) => x.subject === 'MATH' && x.level === 'DZI');
    // Главното откритие: при еднаква оценка математиката вдига бала в много повече специалности
    // (по-малко от 2 пъти, откакто СА и НБУ приемат ДЗИ по кой да е предмет).
    expect(math.improves).toBeGreaterThan(eng.improves * 1.5);
    expect(eng.lostTargets).toEqual(['su-kompyutarni-nauki-redovna']);
    expect(math.lostTargets).toEqual([]);
  });

  it('POST /v1/validate checks syntax and the all-6.00 maximum', async () => {
    expect((await post('/v1/validate', { expr: '3*DZI(BEL) + DIP_AVG', maxBal: 24 })).json()).toMatchObject({
      ok: true,
      computedMax: 24,
    });
    expect((await post('/v1/validate', { expr: '3*DZI(BEL) + DIP_AVG', maxBal: 30 })).json().ok).toBe(false);
    expect((await post('/v1/validate', { expr: '3*DZI(BEL) +' })).json()).toMatchObject({ ok: false });
  });

  it('GET /v1/accuracy exposes the backtest', async () => {
    const r = (await app.inject('/v1/accuracy')).json();
    expect(r.pairs).toBeGreaterThan(50);
    expect(r.universities).toContain('PU');
  });

  it('serves OpenAPI docs', async () => {
    expect((await app.inject('/docs/json')).json().info.title).toContain('Твоят факултет');
  });
});

describe('професионални направления', () => {
  it('всяка специалност има направление от ПМС 125/2002', async () => {
    const all = (await app.inject('/v1/programmes')).json() as { id: string; directionCode: string | null }[];
    expect(all.filter((p) => !p.directionCode).map((p) => p.id)).toEqual([]);
    for (const p of all) expect(p.directionCode).toMatch(/^\d{1,2}\.\d{1,2}$/);
  });

  it('филтър по направление', async () => {
    const law = (await app.inject('/v1/programmes?direction=3.6')).json() as { id: string; directionCode: string }[];
    expect(law.map((p) => p.id)).toContain('su-pravo-redovna');
    expect(law.every((p) => p.directionCode === '3.6')).toBe(true);
    const two = (await app.inject('/v1/programmes?direction=3.6,7.1')).json() as { directionCode: string }[];
    expect(new Set(two.map((p) => p.directionCode))).toEqual(new Set(['3.6', '7.1']));
    expect((await app.inject('/v1/programmes?direction=3.6;drop')).statusCode).toBe(400);
  });
});
