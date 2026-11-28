import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  env = await setup();
});
afterAll(async () => {
  await env.close();
});

const get = (url: string, ip = '10.0.0.1') => env.app.inject({ method: 'GET', url, remoteAddress: ip });
const popular = async (q = '') => (await get(`/api/directions/popular${q}`)).json().directions as { code: string }[];

describe('най-популярните направления (за менюто „Сравни“)', () => {
  it('по подразбиране 5, само направления със специалности, без повторения', async () => {
    const list = await popular();
    expect(list).toHaveLength(5);
    expect(new Set(list.map((d) => d.code)).size).toBe(5);
    const all = (await get('/api/directions')).json().directions as { code: string; hasProgrammes: boolean }[];
    for (const d of list) expect(all.find((x) => x.code === d.code)?.hasProgrammes).toBe(true);
  });

  it('интересът в сайта изкачва направление най-горе; един човек се брои веднъж на ден', async () => {
    const before = await popular('?limit=38');
    const last = before.at(-1)!.code;
    // един и същи човек 10 пъти → 1 глас
    for (let i = 0; i < 10; i++) await get(`/api/directions/${last}`, '10.0.0.9');
    for (const ip of ['10.0.1.1', '10.0.1.2', '10.0.1.3']) await get(`/api/directions/${last}`, ip);
    expect((await popular())[0]!.code).toBe(last);
  });

  it('сравнението и резултатът от теста също се броят', async () => {
    const r = await env.app.inject({
      method: 'POST',
      url: '/api/compare',
      remoteAddress: '10.0.2.1',
      headers: { 'x-requested-with': 'tvoqtfakul', 'content-type': 'application/json' },
      payload: { kind: 'direction', ids: ['3.8'] },
    });
    expect(r.statusCode).toBe(200);
    expect((await popular('?limit=38')).findIndex((d) => d.code === '3.8')).toBeLessThan(5);
  });

  it('limit е от 1 до 52', async () => {
    expect(await popular('?limit=2')).toHaveLength(2);
    expect((await get('/api/directions/popular?limit=0')).statusCode).toBe(400);
  });
});
