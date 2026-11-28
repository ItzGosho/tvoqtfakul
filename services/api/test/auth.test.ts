import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, PASSWORD, setup } from './helpers.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup({ flags: { teacher_registration: true, teacher_dashboard: true } })));
afterAll(async () => env.close());

describe('регистрация и вход', () => {
  it('регистрира ученик, слага httpOnly бисквитка и не връща хеша', async () => {
    const c = new Client(env.app);
    const r = await c.post('/api/auth/register', { email: 'New@Example.com', password: 'dobra-parola-1', name: 'Нов' });
    expect(r.statusCode).toBe(201);
    expect(r.json().user).toMatchObject({ email: 'new@example.com', role: 'student', teacherStatus: 'none' });
    expect(r.body).not.toContain('argon2');
    const cookie = r.cookies.find((x) => x.name === 'tvoqtfakul_session')!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Lax');
    expect((await c.get('/api/auth/me')).json().user.email).toBe('new@example.com');
  });

  it('отказва дублиран имейл, къса парола и непозната роля', async () => {
    const c = new Client(env.app);
    expect(
      (await c.post('/api/auth/register', { email: 'new@example.com', password: 'dobra-parola-1', name: 'X' }))
        .statusCode,
    ).toBe(409);
    expect((await c.post('/api/auth/register', { email: 'a@b.bg', password: 'short', name: 'X' })).statusCode).toBe(
      400,
    );
    expect(
      (await c.post('/api/auth/register', { email: 'a@b.bg', password: 'dobra-parola-1', name: 'X', role: 'admin' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await c.post('/api/auth/register', { email: 'not-an-email', password: 'dobra-parola-1', name: 'X' })).statusCode,
    ).toBe(400);
  });

  it('учител при регистрация чака одобрение', async () => {
    const c = new Client(env.app);
    const r = await c.post('/api/auth/register', {
      email: 't@example.com',
      password: 'dobra-parola-1',
      name: 'Т',
      role: 'teacher',
    });
    expect(r.json().user.teacherStatus).toBe('pending');
    expect((await c.get('/api/classes')).statusCode).toBe(403);
  });

  it('грешна парола и несъществуващ имейл дават еднакъв отговор', async () => {
    const c = new Client(env.app);
    const a = await c.post('/api/auth/login', { email: 'uchenik@tvoqtfakul.test', password: 'greshna-parola' });
    const b = await c.post('/api/auth/login', { email: 'nyama@tvoqtfakul.test', password: 'greshna-parola' });
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json().message).toBe(b.json().message);
  });

  it('изход чисти сесията', async () => {
    const c = await new Client(env.app).login('uchenik@tvoqtfakul.test');
    await c.post('/api/auth/logout');
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
  });

  it('смяна на парола обезсилва старите сесии', async () => {
    const other = await new Client(env.app).login('uchenik5@tvoqtfakul.test');
    const c = await new Client(env.app).login('uchenik5@tvoqtfakul.test');
    expect((await c.put('/api/auth/password', { current: PASSWORD, next: 'nova-parola-12345' })).statusCode).toBe(200);
    expect((await other.get('/api/auth/me')).statusCode).toBe(401);
    expect((await c.get('/api/auth/me')).statusCode).toBe(200);
    await c.put('/api/auth/password', { current: 'nova-parola-12345', next: PASSWORD });
  });

  it('подправен токен не се приема', async () => {
    const c = await new Client(env.app).login('uchenik@tvoqtfakul.test');
    const [h, , s] = c.cookie.replace('tvoqtfakul_session=', '').split('.');
    const fake = Buffer.from(JSON.stringify({ sub: 'x', tv: 0 })).toString('base64url');
    c.cookie = `tvoqtfakul_session=${h}.${fake}.${s}`;
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
  });
});

describe('CSRF защита', () => {
  it('отказва промяна без X-Requested-With', async () => {
    const r = await env.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'a', password: 'b' } });
    expect(r.statusCode).toBe(403);
  });
  it('отказва заявка от чужд произход', async () => {
    const c = new Client(env.app);
    const r = await c.req(
      'POST',
      '/api/auth/login',
      { email: 'uchenik@tvoqtfakul.test', password: PASSWORD },
      { origin: 'https://evil.example' },
    );
    expect(r.statusCode).toBe(403);
  });
  it('приема заявка от собствения произход', async () => {
    const c = new Client(env.app);
    const r = await c.req(
      'POST',
      '/api/auth/login',
      { email: 'uchenik@tvoqtfakul.test', password: PASSWORD },
      { origin: 'http://localhost:5173' },
    );
    expect(r.statusCode).toBe(200);
  });
});

describe('роли', () => {
  it('ученик няма достъп до админ и учителски маршрути', async () => {
    const c = await new Client(env.app).login('uchenik@tvoqtfakul.test');
    expect((await c.get('/api/admin/stats')).statusCode).toBe(403);
    expect((await c.get('/api/classes')).statusCode).toBe(403);
  });
  it('без вход: 401', async () => {
    const c = new Client(env.app);
    expect((await c.get('/api/me/profile')).statusCode).toBe(401);
    expect((await c.get('/api/admin/stats')).statusCode).toBe(401);
  });
  it('учителят не може да вижда чужд клас', async () => {
    const admin = await new Client(env.app).login('admin@tvoqtfakul.test');
    const t2 = new Client(env.app);
    await t2.post('/api/auth/register', {
      email: 't2@example.com',
      password: 'dobra-parola-1',
      name: 'Т2',
      role: 'teacher',
    });
    const id = (await t2.get('/api/auth/me')).json().user.id;
    expect((await admin.post(`/api/admin/teachers/${id}/decision`, { approve: true })).statusCode).toBe(200);
    const teacher = await new Client(env.app).login('uchitel@tvoqtfakul.test');
    const demo = (await teacher.get('/api/classes')).json()[0];
    expect((await t2.get(`/api/classes/${demo.id}/dashboard`)).statusCode).toBe(404);
  });
});
