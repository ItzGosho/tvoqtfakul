import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

const TOKEN = 'test-internal-token';
let dir: string;
let file: string;
let app: FastifyInstance;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'tvoqtfakul-bal-'));
  file = join(dir, 'overrides.json');
  app = await buildApp({ overridesFile: file, internalToken: TOKEN, rateLimitMax: 1000 });
});
afterAll(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

const internal = (method: 'GET' | 'PUT' | 'POST', url: string, payload?: object, token = TOKEN) =>
  app.inject({ method, url, payload, headers: { 'x-internal-token': token } });

describe('internal admin endpoints', () => {
  it('rejects requests without the right token', async () => {
    expect((await app.inject({ method: 'GET', url: '/internal/overrides' })).statusCode).toBe(401);
    expect((await internal('GET', '/internal/overrides', undefined, 'wrong-token-xxxxxxx')).statusCode).toBe(401);
  });

  it('refuses a formula whose all-6.00 maximum does not match', async () => {
    const r = await internal('PUT', '/internal/programmes/su-pravo-redovna', {
      expr: '3*DZI(BEL) + DIP_AVG',
      maxBal: 30,
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().computedMax).toBe(24);
  });

  it('refuses a formula with a syntax error and says where', async () => {
    const r = await internal('PUT', '/internal/programmes/su-pravo-redovna', { expr: '3*DZI(BEL) +', maxBal: 24 });
    expect(r.statusCode).toBe(422);
    expect(r.json().position).toBeTypeOf('number');
  });

  it('saves a valid edit, persists it to disk and serves it immediately', async () => {
    const r = await internal('PUT', '/internal/programmes/su-pravo-redovna', {
      expr: '3*DZI(BEL) + DIP_AVG + 0*DIP(BEL)',
      maxBal: 24,
      year: 2027,
      sourceUrl: 'https://example.org/2027.pdf',
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().before.expr).toBe('3*DZI(BEL) + DIP_AVG');
    expect(r.json().after.year).toBe(2027);
    const pub = (await app.inject('/v1/programmes/su-pravo-redovna')).json();
    expect(pub.edited).toBe(true);
    expect(pub.expr).toContain('0*DIP(BEL)');
    expect(JSON.parse(readFileSync(file, 'utf8')).formulas['su-pravo-redovna'].year).toBe(2027);
  });

  it('imports minimum scores and validates them against the formula', async () => {
    const bad = await internal('POST', '/internal/minimums', {
      rows: [
        {
          programmeId: 'unwe-ikonomika-redovna',
          year: 2026,
          round: '1',
          group: 'общо',
          minBal: 99,
          sourceUrl: 'https://x.org',
        },
      ],
    });
    expect(bad.statusCode).toBe(422);
    const ok = await internal('POST', '/internal/minimums', {
      rows: [
        {
          programmeId: 'unwe-ikonomika-redovna',
          year: 2026,
          round: '1',
          group: 'общо',
          minBal: 20.5,
          sourceUrl: 'https://x.org',
        },
      ],
    });
    expect(ok.json()).toEqual({ imported: 1 });
    const p = (await app.inject('/v1/programmes/unwe-ikonomika-redovna')).json();
    expect(p.hasMinimums).toBe(true);
  });

  it('a fresh instance reloads the saved overrides', async () => {
    const again = await buildApp({ overridesFile: file, internalToken: TOKEN });
    const p = (await again.inject('/v1/programmes/su-pravo-redovna')).json();
    expect(p.year).toBe(2027);
    await again.close();
  });
});

describe('POST /v1/evaluate-batch', () => {
  it('evaluates a list of targets and flags unknown ids', async () => {
    const r = (
      await app.inject({
        method: 'POST',
        url: '/v1/evaluate-batch',
        payload: { grades: { 'DZI:BEL': 5, 'DIP:AVG': 5 }, ids: ['mus-meditsina-redovna', 'nope'] },
      })
    ).json();
    expect(r.results[0].bal).toBeNull();
    expect(r.results[0].missing.length).toBeGreaterThan(0);
    expect(r.results[1].error).toBe('unknown_or_not_computable');
  });
});

describe('internal endpoints are absent without a token', () => {
  it('404s', async () => {
    const plain = await buildApp();
    expect((await plain.inject('/internal/overrides')).statusCode).toBe(404);
    await plain.close();
  });
});
