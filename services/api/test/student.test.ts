import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, Client, PASSWORD, setup } from './helpers.js';
import { DEMO_CLASS_CODE } from '../src/db/seed.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup()));
afterAll(async () => env.close());

describe('профил и табло на ученика', () => {
  it('записва оценки и цели и смята бала през услугата за бал', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const r = await c.put('/api/me/profile', {
      grades: { 'DIP:AVG': 5.5, 'DZI:BEL': 5.8 },
      targets: ['su-pravo-redovna'],
      gender: 'f',
    });
    expect(r.statusCode).toBe(200);
    const o = (await c.get('/api/me/overview')).json();
    expect(o.targets.results[0]).toMatchObject({ id: 'su-pravo-redovna', bal: 22.9 }); // 3×5.8 + 5.5
    expect(o.countdown.belDzi).toBe('2027-05-19T08:30:00+03:00');
    expect(o.countdown.daysToBelDzi).toBeGreaterThan(0);
  });

  it('отметки на пътя и следваща стъпка', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    await c.put('/api/me/profile', { grades: { 'DIP:AVG': 5.5, 'DZI:BEL': 5.8 }, targets: ['su-pravo-redovna'] });
    const o = (await c.get('/api/me/overview')).json();
    expect(o.steps.map((x: { id: string; done: boolean }) => [x.id, x.done])).toEqual([
      ['direction', true],
      ['grades', true],
      ['targets', true],
      ['secondDzi', false],
    ]);
    expect(o.next).toBe('secondDzi');
    await c.put('/api/me/profile', { grades: { 'DIP:AVG': 5.5, 'DZI:BEL': 5.8, 'DZI2:ENG': 5 } });
    expect((await c.get('/api/me/overview')).json().next).toBe('prepare');
  });

  it('частична промяна не трие другите полета', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    await c.put('/api/me/profile', { graduationYear: 2027 });
    const p = (await c.get('/api/me/profile')).json();
    expect(p.targets).toEqual(['su-pravo-redovna']);
    expect(p.graduationYear).toBe(2027);
  });

  it('отхвърля невалидни оценки и непознати специалности', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    expect((await c.put('/api/me/profile', { grades: { 'DZI:BEL': 7 } })).statusCode).toBe(400);
    expect((await c.put('/api/me/profile', { grades: { "'; drop table users;--": 5 } })).statusCode).toBe(400);
    const bad = await c.put('/api/me/profile', { targets: ['nyama-takava'] });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().message).toContain('nyama-takava');
  });

  it('при спряна услуга за бал връща 503, а не 500', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    env.setBalDown(true);
    const r = await c.get('/api/me/overview');
    env.setBalDown(false);
    expect(r.statusCode).toBe(503);
  });
});

describe('класове от страна на ученика', () => {
  it('влизането иска съгласие и валиден код', async () => {
    const c = new Client(env.app);
    await c.post('/api/auth/register', { email: 'join@example.com', password: 'dobra-parola-1', name: 'Влизащ' });
    expect((await c.post('/api/me/classes/join', { code: DEMO_CLASS_CODE, consent: false })).statusCode).toBe(422);
    expect((await c.post('/api/me/classes/join', { code: 'XXXXXX', consent: true })).statusCode).toBe(404);
    expect(
      (await c.post('/api/me/classes/join', { code: DEMO_CLASS_CODE.toLowerCase(), consent: true })).statusCode,
    ).toBe(200);
    const mine = (await c.get('/api/me/classes')).json();
    expect(mine).toHaveLength(1);
    expect(mine[0].teacher).toBe('Мария Учителска');
    expect((await c.del(`/api/me/classes/${mine[0].id}`)).statusCode).toBe(200);
    expect((await c.get('/api/me/classes')).json()).toHaveLength(0);
  });
});

describe('GDPR', () => {
  it('износ на данните', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const r = await c.get('/api/me/export');
    expect(r.headers['content-disposition']).toContain('attachment');
    const d = r.json();
    expect(d.user.email).toBe('uchenik@tvoqtfakul.test');
    expect(d.profile.targets).toEqual(['su-pravo-redovna']);
    expect(JSON.stringify(d)).not.toContain('passwordHash');
  });

  it('изтриване на профила (иска парола) премахва всичко', async () => {
    const c = new Client(env.app);
    await c.post('/api/auth/register', { email: 'del@example.com', password: 'dobra-parola-1', name: 'Изтриван' });
    await c.post('/api/me/classes/join', { code: DEMO_CLASS_CODE, consent: true });
    expect((await c.del('/api/me', { password: 'greshna-parola' })).statusCode).toBe(401);
    expect((await c.del('/api/me', { password: 'dobra-parola-1' })).statusCode).toBe(200);
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
    const again = new Client(env.app);
    expect(
      (await again.post('/api/auth/login', { email: 'del@example.com', password: 'dobra-parola-1' })).statusCode,
    ).toBe(401);
  });

  it('администраторът не може да изтрие сам себе си', async () => {
    const c = await as(env.app, 'admin@tvoqtfakul.test');
    expect((await c.del('/api/me', { password: PASSWORD })).statusCode).toBe(403);
  });
});
