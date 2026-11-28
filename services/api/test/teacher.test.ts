import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, setup } from './helpers.js';
import { secondDzi } from '../src/routes/classes.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup({ flags: { teacher_registration: true, teacher_dashboard: true } })));
afterAll(async () => env.close());

describe('табло на учителя', () => {
  it('показва агрегати и имена само на учениците в риск', async () => {
    const t = await as(env.app, 'uchitel@tvoqtfakul.test');
    const [demo] = (await t.get('/api/classes')).json();
    expect(demo.members).toBe(5);
    const d = (await t.get(`/api/classes/${demo.id}/dashboard`)).json();
    expect(d.members).toBe(5);
    expect(d.notStarted).toBe(1);
    expect(d.secondDzi).toMatchObject({ MATH: 2, ENG: 1, BIO: 1 });
    const names = d.atRisk.map((s: { name: string }) => s.name);
    expect(names).toContain('Елена Рискова');
    expect(names).not.toContain('Анна Отличничка');
    expect(names).not.toContain('Никола Новак');
    const elena = d.atRisk.find((s: { name: string }) => s.name === 'Елена Рискова');
    expect(elena.reasons.join(' ')).toContain('Избраният втори ДЗИ (английски език)');
    // Имената на учениците без риск не излизат никъде в отговора.
    expect(JSON.stringify(d)).not.toContain('Отличничка');
  });

  it('създава клас с код без объркващи знаци и сменя кода', async () => {
    const t = await as(env.app, 'uchitel@tvoqtfakul.test');
    const c = (await t.post('/api/classes', { name: '11 Б' })).json();
    expect(c.joinCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const r = (await t.post(`/api/classes/${c.id}/rotate-code`)).json();
    expect(r.joinCode).not.toBe(c.joinCode);
    expect((await t.del(`/api/classes/${c.id}`)).statusCode).toBe(200);
  });

  it('флагът teacher_dashboard изключва таблото', async () => {
    const admin = await as(env.app, 'admin@tvoqtfakul.test');
    await admin.put('/api/admin/flags/teacher_dashboard', { enabled: false });
    const t = await as(env.app, 'uchitel@tvoqtfakul.test');
    expect((await t.get('/api/classes')).statusCode).toBe(503);
    await admin.put('/api/admin/flags/teacher_dashboard', { enabled: true });
    expect((await t.get('/api/classes')).statusCode).toBe(200);
  });

  it('secondDzi разпознава втория ДЗИ', () => {
    expect(secondDzi({ 'DZI:BEL': 5, 'DZI2:ENG': 5 })).toBe('DZI2:ENG');
    expect(secondDzi({ 'DZI:BEL': 5, 'DIP:MATH': 6 })).toBeNull();
  });
});
