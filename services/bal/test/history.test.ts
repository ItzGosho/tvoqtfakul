/**
 * Минимумите са за няколко години (2022–2026). Историята ги връща всичките,
 * а прогнозата („Влизаш“ / „На косъм“) остава по последната публикувана година.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadCatalog, type MinRow } from '../src/data/catalog.js';
import { thresholds } from '../src/data/classify.js';

const row = (year: number, round: string, group: string, minBal: number): MinRow => ({
  year,
  round,
  group,
  minBal,
  sourceUrl: 'https://example.org',
});

describe('thresholds при няколко години', () => {
  const minimums = [
    row(2022, '1', 'общо', 30),
    row(2024, '1', 'общо', 25),
    row(2026, '1', 'общо', 28),
    row(2026, '2', 'общо', 27),
    row(2023, '1', 'платено', 20),
  ];

  it('ползва последната година, не най-високия или най-стария минимум', () => {
    expect(thresholds({ minimums, forecastYear: 2026 }, false)).toEqual({ year: 2026, round1: 28, floor: 27 });
  });

  it('стара година не се ползва за прогноза, ако за последната няма ред', () => {
    // Платено има само за 2023, а университетът е публикувал и 2026 → прогноза за платено няма.
    expect(thresholds({ minimums, forecastYear: 2026 }, true)).toBeNull();
  });

  it('без forecastYear взима най-новата година сред редовете', () => {
    expect(thresholds({ minimums, forecastYear: null }, false)?.year).toBe(2026);
  });
});

describe('каталог с минимуми 2022–2026', () => {
  const catalog = loadCatalog();
  const psy = catalog.byId.get('pu-psihologiya-redovna')!;

  it('специалност с много години пази всички години', () => {
    expect(psy).toBeDefined();
    expect([...new Set(psy.minimums.map((m) => m.year))].sort()).toEqual([2022, 2023, 2024, 2025, 2026]);
  });

  it('прогнозата е по последната година на университета', () => {
    expect(psy.forecastYear).toBe(2026);
    expect(thresholds(psy, false)?.year).toBe(2026);
    expect(catalog.byId.get('mus-meditsina-redovna')!.forecastYear).toBe(2026);
    expect(thresholds(catalog.byId.get('mus-meditsina-redovna')!, false, 'f')?.year).toBe(2026);
  });

  it('несъвместим минимум от стара година отхвърля само тази година', () => {
    const c = loadCatalog(undefined, {
      formulas: {},
      minimums: [{ programmeId: 'pu-psihologiya-redovna', ...row(2019, '1', 'общо', 99) }],
    });
    const p = c.byId.get('pu-psihologiya-redovna')!;
    expect(p.rejectedMinimums.map((m) => m.year)).toEqual([2019]);
    expect(p.minimums.some((m) => m.year === 2026)).toBe(true);
    expect(thresholds(p, false)?.year).toBe(2026);
  });
});

describe('API: история и прогноза', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildApp({ rateLimitMax: 1000 });
  });
  afterAll(() => app.close());

  it('детайлът връща минимумите от всички години, а оценката е по последната', async () => {
    const d = (await app.inject('/v1/programmes/pu-psihologiya-redovna')).json() as { minimums: MinRow[] };
    expect(new Set(d.minimums.map((m) => m.year))).toEqual(new Set([2022, 2023, 2024, 2025, 2026]));

    const r = await app.inject({
      method: 'POST',
      url: '/v1/programmes/pu-psihologiya-redovna/evaluate',
      payload: { grades: { 'DZI:BEL': 5, 'DZI:BIO': 5.5 } },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { bal: number; thresholds: { year: number } | null };
    expect(body.bal).toBe(32); // 2 × 5.00 + 4 × 5.50
    expect(body.thresholds?.year).toBe(2026);
  });
});
