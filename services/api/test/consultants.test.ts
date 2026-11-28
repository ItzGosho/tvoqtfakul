import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, PASSWORD, as, setup } from './helpers.js';
import { describeHours, emailMatchesUni, isOnline } from '../src/lib/consultants.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup()));
afterAll(async () => env.close());

const question = 'Има ли общежитие за първокурсници и колко струва?';

describe('кариерни консултанти', () => {
  it('работно време: на линия и описание (Europe/Sofia)', () => {
    const hours = [1, 2, 3, 4, 5].map((day) => ({ day, from: '10:00', to: '17:00' }));
    expect(describeHours(hours)).toBe('пон–пет 10:00–17:00');
    // 2026-11-25 е сряда; 12:00 UTC = 14:00 в София.
    expect(isOnline(hours, new Date('2026-11-25T12:00:00Z'))).toBe(true);
    expect(isOnline(hours, new Date('2026-11-25T16:00:00Z'))).toBe(false);
    expect(isOnline(hours, new Date('2026-11-28T12:00:00Z'))).toBe(false);
  });

  it('имейлът трябва да е на домейна на университета', () => {
    expect(emailMatchesUni('ivan@uni-sofia.bg', 'SU')).toBe(true);
    expect(emailMatchesUni('ivan@fmi.uni-sofia.bg', 'SU')).toBe(true);
    expect(emailMatchesUni('ivan@gmail.com', 'SU')).toBe(false);
    expect(emailMatchesUni('ivan@evil-uni-sofia.bg', 'SU')).toBe(false);
  });

  it('регистрация: грешен домейн → 422; верен → чака одобрение', async () => {
    const base = {
      password: 'parola-1234567',
      name: 'Мария',
      role: 'consultant',
      consultantUni: 'TUS',
      consultantTitle: 'Кариерен център',
      consultantProofUrl: 'https://tu-sofia.bg/staff',
    };
    const bad = await new Client(env.app).post('/api/auth/register', { ...base, email: 'maria@gmail.com' });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().message).toContain('tu-sofia.bg');
    const c = new Client(env.app);
    const ok = await c.post('/api/auth/register', { ...base, email: 'maria@tu-sofia.bg' });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().user).toMatchObject({ role: 'consultant', teacherStatus: 'pending', consultantUni: 'TUS' });
    expect((await c.get('/api/consultant/questions')).statusCode).toBe(403);

    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const pending = (await a.get('/api/admin/consultants?status=pending')).json();
    const id = pending.find((x: { email: string }) => x.email === 'maria@tu-sofia.bg').id;
    expect((await a.post(`/api/admin/consultants/${id}/decision`, { approve: true })).json().status).toBe('approved');
    expect((await c.get('/api/consultant/questions')).statusCode).toBe(200);
    const log = (await a.get('/api/admin/audit?entity=user')).json();
    expect(log[0]).toMatchObject({ action: 'consultant_decision', after: { status: 'approved' } });
  });

  it('насочване: консултант на университета → общ → официален контакт', async () => {
    const g = new Client(env.app);
    expect((await g.get('/api/consultants/route?uni=SU')).json()).toMatchObject({ target: 'uni' });
    expect((await g.get('/api/consultants/route?uni=UNWE')).json()).toMatchObject({ target: 'general' });
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const all = (await a.get('/api/admin/consultants')).json();
    const general = all.find((x: { email: string }) => x.email === 'konsultant@tvoqtfakul.test');
    await a.post(`/api/admin/users/${general.id}/block`, { blocked: true });
    const none = (await g.get('/api/consultants/route?uni=UNWE')).json();
    expect(none.target).toBe('none');
    expect(none.contact.url).toMatch(/^https:\/\//);
    const s = await as(env.app, 'uchenik@tvoqtfakul.test');
    const r = await s.post('/api/questions', { uni: 'UNWE', text: question });
    expect(r.statusCode).toBe(409);
    expect(r.json().contact.uni).toBe('UNWE');
    const blockedLogin = await new Client(env.app).post('/api/auth/login', {
      email: 'konsultant@tvoqtfakul.test',
      password: PASSWORD,
    });
    expect(blockedLogin.statusCode).toBe(403);
    await a.post(`/api/admin/users/${general.id}/block`, { blocked: false });
    await as(env.app, 'konsultant@tvoqtfakul.test');
  });

  it('кандидат пита, консултантът отговаря, кандидатът вижда отговора; максимум 3 отворени', async () => {
    const s = await as(env.app, 'uchenik4@tvoqtfakul.test');
    const r = await s.post('/api/questions', { uni: 'SU', text: question, context: 'Право, СУ' });
    expect(r.statusCode).toBe(201);
    expect(r.json().target).toBe('uni');
    for (let i = 0; i < 2; i++)
      expect((await s.post('/api/questions', { uni: 'SU', text: `${question} ${i}` })).statusCode).toBe(201);
    expect((await s.post('/api/questions', { uni: 'SU', text: question })).statusCode).toBe(429);

    const c = await as(env.app, 'konsultant-su@tvoqtfakul.test');
    const inbox = (await c.get('/api/consultant/questions?status=open')).json();
    expect(inbox.length).toBe(3);
    expect(inbox[0]).toMatchObject({ askerFirstName: 'Анна', context: 'Право, СУ' });
    expect(inbox[0].askerEmail).toBeUndefined();
    const ans = await c.post(`/api/consultant/questions/${inbox[0].id}/answer`, {
      answer: 'Да, вижте страницата на СДК.',
    });
    expect(ans.json().status).toBe('answered');
    await c.post(`/api/consultant/questions/${inbox[1].id}/report`);

    // Общият консултант не вижда въпроси за СУ (СУ има свой консултант).
    const g = await as(env.app, 'konsultant@tvoqtfakul.test');
    expect((await g.get('/api/consultant/questions')).json()).toHaveLength(0);

    const mine = (await s.get('/api/questions/mine')).json();
    expect(mine.unread).toBe(1);
    expect(mine.questions.find((q: { status: string }) => q.status === 'answered')).toMatchObject({
      answer: 'Да, вижте страницата на СДК.',
      answeredByName: 'Демо консултант СУ',
      uniName: expect.stringContaining('Софийски'),
    });
    await s.post('/api/questions/mine/seen');
    expect((await s.get('/api/questions/mine')).json().unread).toBe(0);
    // След отговора има място за нов въпрос.
    expect((await s.post('/api/questions', { uni: 'SU', text: question })).statusCode).toBe(201);

    const a = await as(env.app, 'admin@tvoqtfakul.test');
    expect((await a.get('/api/admin/questions/reported')).json()).toHaveLength(1);
  });

  it('гост не може да праща въпрос към консултант', async () => {
    expect((await new Client(env.app).post('/api/questions', { uni: 'SU', text: question })).statusCode).toBe(401);
  });

  it('консултантът сменя работното си време', async () => {
    const c = await as(env.app, 'konsultant-su@tvoqtfakul.test');
    const r = await c.put('/api/consultant/me', { hours: [{ day: 6, from: '09:00', to: '12:00' }] });
    expect(r.json().hoursText).toBe('съб 09:00–12:00');
    expect((await c.get('/api/consultant/me')).json()).toMatchObject({ status: 'approved', uni: 'SU' });
  });
});
