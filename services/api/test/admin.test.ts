import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, setup } from './helpers.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup({ flags: { teacher_registration: true, teacher_dashboard: true } })));
afterAll(async () => env.close());

describe('админ панел', () => {
  it('одобрява чакащ учител и записва в одита', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const pending = (await a.get('/api/admin/teachers?status=pending')).json();
    expect(pending.map((t: { email: string }) => t.email)).toContain('chakasht@tvoqtfakul.test');
    const id = pending.find((t: { email: string }) => t.email === 'chakasht@tvoqtfakul.test').id;
    expect((await a.post(`/api/admin/teachers/${id}/decision`, { approve: true })).json().teacherStatus).toBe(
      'approved',
    );
    const t = await as(env.app, 'chakasht@tvoqtfakul.test');
    expect((await t.get('/api/classes')).statusCode).toBe(200);
    const log = (await a.get('/api/admin/audit?entity=user')).json();
    expect(log[0]).toMatchObject({
      action: 'teacher_decision',
      actor: 'admin@tvoqtfakul.test',
      after: { teacherStatus: 'approved' },
    });
  });

  it('проверява формула на живо', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    expect(
      (await a.post('/api/admin/formulas/validate', { expr: '3*DZI(BEL) + DIP_AVG', maxBal: 24 })).json(),
    ).toMatchObject({ ok: true, computedMax: 24 });
    const bad = (await a.post('/api/admin/formulas/validate', { expr: '3*DZI(BEL) +' })).json();
    expect(bad.ok).toBe(false);
    expect(bad.position).toBeTypeOf('number');
  });

  it('редактира формула: грешната се отказва, вярната се записва и одитира', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const wrong = await a.put('/api/admin/programmes/su-pravo-redovna', {
      expr: '4*DZI(BEL) + DIP_AVG',
      maxBal: 24,
      sourceUrl: 'https://example.org',
    });
    expect(wrong.statusCode).toBe(422);
    const ok = await a.put('/api/admin/programmes/su-pravo-redovna', {
      expr: '2*DZI(BEL) + DIP(BEL) + DIP_AVG',
      maxBal: 24,
      year: 2027,
      sourceUrl: 'https://www.uni-sofia.bg/2027',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ year: 2027, edited: true });
    const [entry] = (await a.get('/api/admin/audit?entity=programme')).json();
    expect(entry.action).toBe('formula_update');
    expect(entry.before.expr).toBe('3*DZI(BEL) + DIP_AVG');
    expect(entry.after.expr).toBe('2*DZI(BEL) + DIP(BEL) + DIP_AVG');
    // Ученическото табло веднага смята по новата формула.
    const s = await as(env.app, 'uchenik4@tvoqtfakul.test');
    const r = (await s.get('/api/me/overview')).json();
    expect(r.targets.results.find((x: { id: string }) => x.id === 'su-pravo-redovna').bal).toBe(2 * 5.8 + 6 + 5.9);
  });

  it('импортира минимуми от CSV и отказва грешни редове', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const header = 'programme_id,year,round,group,min_bal,source_url';
    const bad = await a.post('/api/admin/minimums/import', {
      csv: `${header}\nunwe-ikonomika-redovna,2026,1,общо,"99,5",https://x.org`,
    });
    expect(bad.statusCode).toBe(422);
    const noHeader = await a.post('/api/admin/minimums/import', { csv: 'a,b\n1,2' });
    expect(noHeader.statusCode).toBe(422);
    const ok = await a.post('/api/admin/minimums/import', {
      csv: `${header}\nunwe-ikonomika-redovna,2026,1,общо,"20,50",https://x.org\nunwe-ikonomika-redovna,2026,2,общо,19.8,https://x.org`,
    });
    expect(ok.json()).toEqual({ imported: 2 });
  });

  it('флагове: смяна с одит; демо режимът се вижда публично', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    expect((await a.get('/api/admin/flags')).json().length).toBeGreaterThanOrEqual(5);
    await a.put('/api/admin/flags/demo_mode', { enabled: true });
    expect((await env.app.inject('/api/flags')).json().demo_mode).toBe(true);
    await a.put('/api/admin/flags/demo_mode', { enabled: false });
    expect((await a.put('/api/admin/flags/nyama', { enabled: true })).statusCode).toBe(404);
  });

  it('регистрацията може да се затвори с флаг', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    await a.put('/api/admin/flags/registration', { enabled: false });
    const r = await env.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'x-requested-with': 'tvoqtfakul' },
      payload: { email: 'closed@example.com', password: 'dobra-parola-1', name: 'X' },
    });
    expect(r.statusCode).toBe(403);
    await a.put('/api/admin/flags/registration', { enabled: true });
  });

  it('статистика', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const s = (await a.get('/api/admin/stats')).json();
    expect(s.users.student).toBe(5);
    expect(s.classes).toBe(1);
  });
});
