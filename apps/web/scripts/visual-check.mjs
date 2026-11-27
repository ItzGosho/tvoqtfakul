import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const base = 'http://localhost:4173',
  root = resolve('dist');
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const fixture = spawn(process.execPath, ['--import', 'tsx', 'scripts/dev-fixture.ts'], {
  env: { ...process.env, KURS_WEB_ORIGIN: base },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let fixtureLog = '';
fixture.stdout.on('data', (d) => (fixtureLog += d));
fixture.stderr.on('data', (d) => (fixtureLog += d));
async function ready(url) {
  for (let i = 0; i < 100; i++) {
    if (fixture.exitCode !== null) throw new Error(fixtureLog);
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Not ready: ${url}\n${fixtureLog}`);
}
let browser, server;
const report = {
  status: 'running',
  checks: [],
  accessibility: [],
  screenshots: [],
  consoleErrors: [],
  cspViolations: [],
};
try {
  await ready('http://127.0.0.1:4000/api/health');
  for (const [name, url] of [
    ['api', 'http://127.0.0.1:4000/api/docs/json'],
    ['bal', 'http://127.0.0.1:4001/docs/json'],
  ]) {
    const schema = await (await fetch(url)).json();
    assert(schema.openapi);
    report.checks.push(`${name} OpenAPI: ${Object.keys(schema.paths).length} routes`);
  }
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, base);
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/bal/')) {
        const isBal = url.pathname.startsWith('/bal/');
        const parts = [];
        for await (const chunk of req) parts.push(chunk);
        const body = Buffer.concat(parts);
        const headers = { ...req.headers };
        delete headers.host;
        delete headers.connection;
        const response = await fetch(
          `http://127.0.0.1:${isBal ? 4001 : 4000}${isBal ? url.pathname.slice(4) : url.pathname}${url.search}`,
          { method: req.method, headers, body: body.length ? body : undefined, redirect: 'manual' },
        );
        res.statusCode = response.status;
        response.headers.forEach((v, k) => {
          if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k))
            res.setHeader(k, v);
        });
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      let path = resolve(root, '.' + decodeURIComponent(url.pathname));
      if (!path.startsWith(root + sep) && path !== root) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (!extname(path) || !existsSync(path)) path = resolve(root, 'index.html');
      const content = await readFile(path);
      res.setHeader('Content-Security-Policy', csp);
      res.setHeader(
        'Content-Type',
        {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.woff2': 'font/woff2',
          '.svg': 'image/svg+xml',
        }[extname(path)] ?? 'application/octet-stream',
      );
      res.end(content);
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  });
  await new Promise((r) => server.listen(4173, '127.0.0.1', r));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(e.message));
  await page.exposeFunction('reportCsp', (e) => report.cspViolations.push(e));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      window.reportCsp({ directive: e.violatedDirective, blocked: e.blockedURI }),
    ),
  );
  const go = async (path) => {
    await page.goto(base + path);
    await page.waitForLoadState('networkidle');
    assert.equal(await page.getByText('Не успяхме да покажем страницата').count(), 0);
  };
  const shot = async (name) => {
    await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true });
    report.screenshots.push(name);
  };
  async function captureRoute(path, name) {
    await go(path);
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      for (const viewport of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(viewport);
        await overflow(path);
        await accessibility(`${name}-${theme}-${viewport.width}`);
        await shot(`${name}-${theme}-${viewport.width}`);
      }
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await overflow(path);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
  async function accessibility(label) {
    await page.evaluate(axeSource);
    const r = await page.evaluate(async () =>
      window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }),
    );
    report.accessibility.push({
      page: label,
      violations: r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      })),
    });
  }
  async function overflow(label) {
    const r = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      offenders: [...document.querySelectorAll('body *')]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== 'absolute')
        .slice(0, 8)
        .map((e) => e.className),
    }));
    assert(r.scroll <= r.width, `${label}: ${JSON.stringify(r)}`);
  }
  async function login(email) {
    await go('/login');
    await page.getByLabel('Имейл', { exact: true }).fill(email);
    await page.getByLabel('Парола', { exact: true }).fill('Kurs-Demo-2026');
    await page.getByRole('button', { name: 'Влез', exact: true }).click();
    await page.waitForURL((url) => !url.pathname.includes('login'));
    await page.waitForLoadState('networkidle');
  }
  async function logout() {
    await page.getByRole('button', { name: 'Изход', exact: true }).click();
    await page.waitForURL(`${base}/`);
    await page.getByRole('link', { name: 'Вход', exact: true }).waitFor();
  }
  await mkdir('screenshots', { recursive: true });
  await go('/directions');
  await page.getByRole('button', { name: 'Започни', exact: true }).click();
  await page.locator('.choice-chips button').first().click();
  await page.reload();
  await page.getByRole('button', { name: 'Започни', exact: true }).click();
  assert.equal(await page.locator('.choice-chips button[aria-pressed="true"]').count(), 1);
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Напред', exact: true }).click();
    await page.locator('.choice-chips button').first().click();
  }
  await page.getByRole('button', { name: 'Покажи посоката', exact: true }).click();
  await page.waitForURL('**/directions?result=1');
  await page.locator('.university-card').first().waitFor();
  await accessibility('guest discovery results');
  report.checks.push('Guest discovery: six questions, reload persistence and university results');
  await go('/calculator');
  await page.getByLabel('Общ успех от дипломата', { exact: true }).fill('5,80');
  await page.getByLabel('Очаквана оценка на ДЗИ по БЕЛ').fill('5,50');
  await page.getByRole('button', { name: 'Покажи шансовете' }).click();
  await page.locator('.programme-card').first().waitFor();
  await page.waitForLoadState('networkidle');
  await shot('calculator');
  await accessibility('calculator desktop');
  // Гостът не вижда „Моите цели“ и „Моята посока“.
  assert.equal(await page.getByRole('link', { name: 'Моите цели' }).count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Моята посока' }).count(), 0);
  report.checks.push('guest nav has no personal items');
  // Меню по пътя на ученика: „Открий посока“ е първа, календарът е под „Подготовка“.
  const guestNav = await page.locator('.desktop-nav a').allInnerTexts();
  assert.deepEqual(
    guestNav.map((t) => t.trim()),
    ['Открий посока', 'Калкулатор', 'Подготовка'],
  );
  report.checks.push('guest nav order');
  // Втори ДЗИ: един бутон, оценките от калкулатора са попълнени.
  await go('/second-dzi');
  assert.equal(await page.getByRole('button', { name: 'Покажи шансовете' }).isVisible(), false);
  await page.getByRole('button', { name: 'Сравни предметите' }).click();
  await page.locator('.second-dzi-card').first().waitFor();
  await shot('second-dzi');
  report.checks.push('second DZI single form');
  // План за БЕЛ: три етапа вместо 22 карти.
  await go('/dzi');
  await page.locator('.plan-phase').first().waitFor();
  assert((await page.locator('.plan-phase').count()) >= 2);
  await shot('dzi-plan');
  report.checks.push('BEL plan grouped into phases');
  // „Подготовка“ остава активна и в календара; табовете водят между трите страници.
  await page.getByRole('navigation', { name: 'Подготовка' }).getByRole('link', { name: 'Календар' }).click();
  await page.waitForURL('**/calendar');
  assert.equal(await page.locator('.desktop-nav a.active').innerText(), 'Подготовка');
  report.checks.push('prep tabs');
  // Началната страница дава двата пътя.
  await go('/');
  await page
    .getByRole('link', { name: /Не знам още/ })
    .first()
    .waitFor();
  await page
    .getByRole('link', { name: /Знам какво искам/ })
    .first()
    .waitFor();
  assert.match(await page.title(), /^Избери специалност с ясна глава\. · Курс$/);
  report.checks.push('landing choices and tab title');
  await go('/calculator');
  await page.locator('.programme-card').first().waitFor();
  for (const column of ['in', 'close', 'out'])
    assert((await page.locator(`.result-column.${column} .programme-card`).count()) > 0);
  report.checks.push('Anonymous calculator: comma grades, three columns');
  await page.setViewportSize({ width: 360, height: 800 });
  await overflow('calculator mobile');
  await page.getByRole('button', { name: /На косъм/ }).click();
  assert(await page.locator('.result-column.close').isVisible());
  assert(!(await page.locator('.result-column.in').isVisible()));
  await accessibility('calculator mobile');
  await shot('calculator-mobile');
  await page.setViewportSize({ width: 1440, height: 1100 });
  // В колоните се виждат само първите няколко карти; търсенето стига до „Право“ (СУ).
  await page.getByLabel('Търси специалност').fill('Право');
  await page.locator('a.programme-title[href="/programmes/su-pravo-redovna"]:visible').first().click();
  await page.waitForLoadState('networkidle');
  await page.locator('.hero-score').filter({ hasText: '22,30' }).waitFor();
  await page
    .getByText(/Какво ти трябва: поне/)
    .first()
    .waitFor();
  report.checks.push('Law: score 22,30, breakdown, invert');
  await accessibility('programme');
  await page.getByRole('button', { name: 'Добави към целите', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  assert(
    await page
      .getByRole('button', { name: 'Добави към целите', exact: true })
      .evaluate((e) => e === document.activeElement),
  );
  await page.getByRole('button', { name: 'Добави към целите', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Име', { exact: true }).fill('Нов ученик');
  await page.getByRole('dialog').getByLabel('Имейл', { exact: true }).fill('journey@kurs.test');
  await page.getByRole('dialog').getByLabel('Парола', { exact: true }).fill('Journey-Test-2026');
  await page.getByRole('button', { name: 'Създай профил и запази' }).click();
  await page.getByRole('link', { name: 'Виж в Моите цели', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.locator('.next-step').waitFor();
  await page.locator('a.programme-title[href="/programmes/su-pravo-redovna"]').waitFor();
  const savedProfile = await (await context.request.get(base + '/api/me/profile')).json();
  assert.equal(savedProfile.grades['DIP:AVG'], 5.8);
  assert(savedProfile.targets.includes('su-pravo-redovna'));
  assert(savedProfile.fit?.directions.length);
  report.checks.push(
    'Guest save sheet: Escape restores focus; registration preserves grades, discovery and target; dashboard next step',
  );
  await captureRoute('/dashboard', 'student-dashboard');
  await shot('student-dashboard');
  await accessibility('student dashboard');
  await go('/profile');
  await page.getByLabel('Общ успех от дипломата', { exact: true }).fill('5,80');
  await page.getByRole('button', { name: 'Запази оценките' }).click();
  await page.getByText('Оценките са запазени.').waitFor();
  report.checks.push('Student profile save');
  await go('/interview');
  await page.getByRole('button', { name: 'Започни разговора' }).click();
  await page.getByLabel('Твоят отговор').waitFor();
  await page.getByLabel('Твоят отговор').fill('Харесвам математика и програмиране.');
  await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
  await page.getByText('Въпрос 2 от 10').first().waitFor();
  await page.reload();
  await page.waitForLoadState('networkidle');
  assert((await page.locator('.messages').innerText()).includes('Харесвам математика'));
  await page.getByLabel('Твоят отговор').fill('Искам да създавам приложения и да работя в екип.');
  await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
  await page.getByText('Въпрос 3 от 10').first().waitFor();
  await shot('ai-interview');
  await accessibility('AI interview');
  report.checks.push('AI: progress and reload restoration');
  for (let i = 0; i < 10; i++) {
    if (await page.getByText('Посоки, които си струва да разгледаш').count()) break;
    const before = await page.locator('.message').count();
    await page.getByLabel('Твоят отговор').fill('Харесвам информатика, технологии и програмиране.');
    await page.getByRole('button', { name: 'Изпрати', exact: true }).click();
    // чакаме отговора: нов въпрос или крайния резултат
    await page.waitForFunction(
      (n) => document.querySelectorAll('.message').length > n + 1 || document.querySelector('.fit-results'),
      before,
    );
  }
  await page.getByText('Посоки, които си струва да разгледаш').waitFor();
  assert.equal(await page.locator('.message').count(), 0);
  report.checks.push('AI: results and conversation erased');
  for (const path of [
    '/second-dzi',
    '/directions',
    '/directions/3.6',
    '/dzi',
    '/calendar',
    '/classes',
    '/settings',
    '/how-it-works',
    '/privacy',
    '/',
    '/about',
    '/calculator',
    '/programmes/su-pravo-redovna',
    '/universities/SU',
    '/cities/sofia',
    '/profile',
    '/interview',
    '/directions?result=1',
  ]) {
    await go(path);
    await page.setViewportSize({ width: 360, height: 800 });
    await overflow(path);
    await page.setViewportSize({ width: 1440, height: 1100 });
    await captureRoute(
      path,
      path === '/' ? 'landing' : path.slice(1).replaceAll('/', '-').replaceAll('?', '-').replaceAll('=', '-'),
    );
    report.checks.push(`Route ${path}`);
  }
  const ics = await context.request.get(base + '/api/calendar.ics');
  assert(ics.ok());
  assert((await ics.text()).includes('BEGIN:VCALENDAR'));
  report.checks.push('ICS download');
  await logout();
  await login('uchitel@kurs.test');
  await page.locator('.class-card').first().click();
  await page.waitForLoadState('networkidle');
  await page.getByText('DEMO12', { exact: true }).waitFor();
  await captureRoute(new URL(page.url()).pathname, 'teacher-dashboard');
  await captureRoute('/teacher', 'teacher');
  await page.locator('.class-card').first().click();
  await page.waitForLoadState('networkidle');
  await shot('teacher-dashboard');
  await accessibility('teacher dashboard');
  await page.setViewportSize({ width: 360, height: 800 });
  await overflow('teacher');
  await page.setViewportSize({ width: 1440, height: 1100 });
  report.checks.push('Teacher dashboard and join code');
  await logout();
  await login('chakasht@kurs.test');
  await page.getByRole('heading', { name: 'Очаквате одобрение от администратор' }).waitFor();
  report.checks.push('Pending teacher');
  await logout();
  await login('admin@kurs.test');
  await go('/admin/formulas/su-pravo-redovna');
  await page.getByText('Формулата е валидна.', { exact: false }).waitFor();
  await captureRoute('/admin/formulas/su-pravo-redovna', 'formula-editor');
  await shot('formula-editor');
  await accessibility('formula editor');
  await page.getByLabel('Формула', { exact: true }).fill('3*DZI(');
  await page.waitForTimeout(550);
  assert(await page.getByRole('button', { name: 'Запазете формулата' }).isDisabled());
  await page.getByLabel('Формула', { exact: true }).fill('3*DZI(BEL) + DIP_AVG');
  await page.getByText('Формулата е валидна.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Запазете формулата' }).click();
  await page.getByText('Формулата е записана.', { exact: false }).waitFor();
  report.checks.push('Formula: live validation, invalid save blocked, valid save');
  for (const path of [
    '/admin',
    '/admin/teachers',
    '/admin/formulas',
    '/admin/minimums',
    '/admin/flags',
    '/admin/audit',
    '/admin/usage',
  ]) {
    await go(path);
    await page.setViewportSize({ width: 360, height: 800 });
    await overflow(path);
    await page.setViewportSize({ width: 1440, height: 1100 });
    await captureRoute(path, path.slice(1).replaceAll('/', '-'));
    report.checks.push(`Admin ${path}`);
  }
  await go('/admin/teachers');
  await page.getByRole('button', { name: 'Одобрете', exact: true }).first().click();
  await page.getByText('Няма заявки с този статус').waitFor();
  report.checks.push('Teacher approval');
  await page.emulateMedia({ colorScheme: 'dark' });
  await go('/calculator');
  await accessibility('dark calculator');
  await shot('calculator-dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await logout();
  await captureRoute('/register', 'register');
  await captureRoute('/login', 'login');
  await go('/dashboard');
  await page.waitForURL('**/login?**');
  report.checks.push('Anonymous protected route redirect');
  await page.route('**/bal/v1/match', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Услугата за бал временно не отговаря' }),
    }),
  );
  await go('/calculator');
  await page.getByLabel('Общ успех от дипломата', { exact: true }).fill('5,50');
  await page.getByLabel('Очаквана оценка на ДЗИ по БЕЛ').fill('5,00');
  await page.getByRole('button', { name: 'Покажи шансовете' }).click();
  await page.getByText('Временно недостъпно', { exact: true }).waitFor();
  report.checks.push('503 unavailable state');
  assert.deepEqual(
    report.accessibility.filter((a) => a.violations.length),
    [],
    'Accessibility violations',
  );
  assert.deepEqual(report.consoleErrors, []);
  assert.deepEqual(report.cspViolations, []);
  report.status = 'passed';
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.status = 'failed';
  report.failure = String(error);
  throw error;
} finally {
  await mkdir('screenshots', { recursive: true });
  await writeFile('screenshots/verification.json', JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  await new Promise((r) => (server ? server.close(r) : r()));
  fixture.kill('SIGTERM');
  await Promise.race([once(fixture, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
}
