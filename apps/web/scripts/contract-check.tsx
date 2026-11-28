import React from 'react';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { setup, PASSWORD } from '../../../services/api/test/helpers.js';
import { api, ApiError } from '../src/api.js';
import { queryClient } from '../src/query.js';
import { SessionProvider } from '../src/context.js';
import App from '../src/App.js';
import { Results } from '../src/results.js';
import type { Match, Profile, ProgrammeDetail, User, ClassDashboard, Interview } from '../src/types.js';
const fixture = await setup();
const checks: string[] = [];
let cookie = '';
const originalFetch = globalThis.fetch;
Object.assign(globalThis, { React, window: { matchMedia: () => ({ matches: false }), dispatchEvent: () => true } });
globalThis.fetch = async (input, init) => {
  const path = String(input),
    isBal = path.startsWith('/bal/');
  const r = await (isBal ? fixture.balApp : fixture.app).inject({
    method: (init?.method ?? 'GET') as 'GET',
    url: isBal ? path.slice(4) : path,
    headers: { ...(init?.headers as Record<string, string>), ...(cookie ? { cookie } : {}) },
    payload: init?.body as string | undefined,
  });
  const session = r.cookies.find((c) => c.name === 'tvoqtfakul_session');
  if (session) cookie = session.value ? `tvoqtfakul_session=${session.value}` : '';
  return new Response(r.body, { status: r.statusCode, headers: r.headers as Record<string, string> });
};
async function load(path: string) {
  const value = await api('GET', path);
  queryClient.setQueryData([path], value);
  return value;
}
async function render(path: string) {
  const html = renderToString(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MemoryRouter>,
  );
  assert(html.includes('<h1'), `Missing heading: ${path}`);
  assert(!html.includes('Не успяхме да покажем страницата'));
  checks.push(`Rendered ${path}`);
  return html;
}
async function login(email: string) {
  const auth = await api<{ user: User }>('POST', '/api/auth/login', { email, password: PASSWORD });
  queryClient.clear();
  queryClient.setQueryData(['/api/auth/me'], auth);
  await load('/api/flags');
  await load('/api/me/profile');
  return auth.user;
}
try {
  const a = (await fixture.app.inject('/api/docs/json')).json(),
    b = (await fixture.balApp.inject('/docs/json')).json();
  assert(a.openapi && b.openapi);
  checks.push(`OpenAPI: ${Object.keys(a.paths).length} API and ${Object.keys(b.paths).length} bal routes`);
  queryClient.setQueryData(['/api/auth/me'], { user: null });
  await load('/api/flags');
  await load('/bal/v1/universities');
  const grades = { 'DIP:AVG': 5.8, 'DZI:BEL': 5.5 };
  const match = await api<Match>('POST', '/bal/v1/match', { grades });
  assert(match.in.length > 0 && match.close.length > 0 && match.out.length > 0);
  checks.push(`Real calculator: ${match.in.length} in, ${match.close.length} close, ${match.out.length} out`);
  const law = await api<ProgrammeDetail>('GET', '/bal/v1/programmes/su-pravo-redovna');
  const score = await api<{ bal: number; gapToIn: number }>('POST', `/bal/v1/programmes/${law.id}/evaluate`, {
    grades,
  });
  assert.equal(score.bal, 22.3);
  assert.equal(score.gapToIn, 1.37);
  checks.push('Law: score 22.30 and gap 1.37');
  const inverse = await api<{ options: unknown[] }>('POST', `/bal/v1/programmes/${law.id}/invert`, { grades });
  assert(inverse.options.length);
  checks.push('Inverse calculation');
  const html = renderToString(
    <MemoryRouter>
      <SessionProvider>
        <Results match={match} />
      </SessionProvider>
    </MemoryRouter>,
  );
  for (const label of [
    'Влизаш',
    'На косъм',
    'Нереалистично',
    'Прогноза по миналогодишни минимуми, не гаранция за прием.',
  ])
    assert(html.includes(label));
  checks.push('Columns and required forecast text render');
  for (const path of [
    '/api/directions',
    '/api/directions/3.6',
    '/api/dzi',
    '/api/bel/plan?hoursPerWeek=4',
    '/api/calendar',
    '/bal/v1/accuracy',
  ])
    await load(path);
  for (const path of [
    '/calculator',
    '/about',
    '/login',
    '/register',
    '/directions',
    '/directions/3.6',
    '/dzi',
    '/calendar',
    '/how-it-works',
    '/privacy',
  ])
    await render(path);
  await login('uchenik@tvoqtfakul.test');
  for (const path of ['/api/me/overview', '/api/me/classes', '/api/ai/status', '/bal/v1/programmes']) await load(path);
  for (const path of ['/dashboard', '/profile', '/classes', '/settings', '/interview', '/second-dzi'])
    await render(path);
  const profile = await api<Profile>('GET', '/api/me/profile');
  const saved = await api<Profile>('PUT', '/api/me/profile', {
    grades: { ...profile.grades, 'DZI:BEL': 5.55 },
    targets: [...profile.targets, 'su-psihologiya-redovna'],
  });
  assert.equal(saved.grades['DZI:BEL'], 5.55);
  assert(saved.targets.includes('su-psihologiya-redovna'));
  checks.push('Client saves grades and goal');
  await api('POST', '/api/me/classes/join', { code: 'DEMO12', consent: true });
  checks.push('Class join with consent');
  const iv = await api<Interview>('POST', '/api/ai/interviews');
  let last = await api<Interview>('POST', `/api/ai/interviews/${iv.id}/messages`, {
    text: 'Харесвам математика и програмиране',
  });
  assert.equal(last.turn, 1);
  const restored = await api<Interview>('GET', `/api/ai/interviews/${iv.id}`);
  assert(restored.transcript?.some((m) => m.text.includes('програмиране')));
  checks.push('Transcript restoration uses text field');
  for (let i = 0; i < 10 && !last.done; i++)
    last = await api<Interview>('POST', `/api/ai/interviews/${iv.id}/messages`, {
      text: 'Информатика, програмиране и работа в екип',
    });
  assert(last.done && last.result?.directions.length);
  const ended = await api<Interview>('GET', `/api/ai/interviews/${iv.id}`);
  assert.equal(ended.transcript?.length, 0);
  checks.push('AI completes with directions and erases transcript');
  assert((await fixture.app.inject('/api/calendar.ics')).body.includes('BEGIN:VCALENDAR'));
  checks.push('ICS calendar');
  await login('uchitel@tvoqtfakul.test');
  const classes = (await load('/api/classes')) as { id: string }[];
  const classId = classes[0]!.id;
  const dash = (await load(`/api/classes/${classId}/dashboard`)) as ClassDashboard;
  assert.equal(dash.class.joinCode, 'DEMO12');
  assert(dash.atRisk.length);
  await render('/teacher');
  await render(`/teacher/classes/${classId}`);
  await login('chakasht@tvoqtfakul.test');
  assert((await render('/teacher')).includes('Чакаш одобрение от администратор'));
  checks.push('Pending teacher gate');
  await login('admin@tvoqtfakul.test');
  for (const path of [
    '/api/admin/stats',
    '/api/admin/teachers?status=pending',
    '/bal/v1/programmes?q=',
    '/api/admin/flags',
    '/api/admin/audit?limit=30',
    '/api/admin/ai-usage',
    `/bal/v1/programmes/${law.id}`,
  ])
    await load(path);
  for (const path of [
    '/admin',
    '/admin/teachers',
    '/admin/formulas',
    `/admin/formulas/${law.id}`,
    '/admin/minimums',
    '/admin/flags',
    '/admin/audit',
    '/admin/usage',
  ])
    await render(path);
  const bad = await api<{ ok: boolean; position?: number }>('POST', '/api/admin/formulas/validate', {
    expr: '3*DZI(',
    maxBal: 24,
  });
  assert.equal(bad.ok, false);
  assert.equal(typeof bad.position, 'number');
  const good = await api<{ ok: boolean; computedMax: number }>('POST', '/api/admin/formulas/validate', {
    expr: '3*DZI(BEL) + DIP_AVG',
    maxBal: 24,
  });
  assert(good.ok && good.computedMax === 24);
  await api('PUT', `/api/admin/programmes/${law.id}`, {
    expr: '3*DZI(BEL) + DIP_AVG',
    maxBal: 24,
    sourceUrl: law.source.url,
  });
  checks.push('Formula validation and save with source');
  const teachers = await api<User[]>('GET', '/api/admin/teachers?status=pending');
  await api('POST', `/api/admin/teachers/${teachers[0]!.id}/decision`, { approve: true });
  assert.equal((await api<User[]>('GET', '/api/admin/teachers?status=pending')).length, 0);
  checks.push('Teacher approval');
  await login('uchenik@tvoqtfakul.test');
  fixture.setBalDown(true);
  try {
    await api('GET', '/api/me/overview');
    assert.fail('Expected 503');
  } catch (e) {
    assert(e instanceof ApiError && e.status === 503);
  }
  checks.push('503 preserved by frontend client');
  const report = { status: 'passed', checks, browserVerified: false };
  await writeFile('screenshots/contract-verification.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  globalThis.fetch = originalFetch;
  await fixture.close();
}
