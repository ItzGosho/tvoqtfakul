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
  env: { ...process.env, TVOQTFAKUL_WEB_ORIGIN: base, TVOQTFAKUL_API_PORT: '0', TVOQTFAKUL_BAL_PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
});
const fixtureReady = new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('QA fixture did not start')), 30000);
  fixture.once('message', (ports) => {
    clearTimeout(timeout);
    resolve(ports);
  });
  fixture.once('error', (error) => {
    clearTimeout(timeout);
    reject(error);
  });
  fixture.once('exit', (code) => {
    clearTimeout(timeout);
    reject(new Error(`QA fixture exited: ${code}\n${fixtureLog}`));
  });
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
  const { apiPort, balPort } = await fixtureReady;
  await ready(`http://127.0.0.1:${apiPort}/api/health`);
  for (const [name, url] of [
    ['api', `http://127.0.0.1:${apiPort}/api/docs/json`],
    ['bal', `http://127.0.0.1:${balPort}/docs/json`],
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
          `http://127.0.0.1:${isBal ? balPort : apiPort}${isBal ? url.pathname.slice(4) : url.pathname}${url.search}`,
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
    if (path === '/universities/SU') {
      assert.equal(await page.locator('.programme-group[open]').count(), 0);
      assert.equal(await page.locator('.programme-card').count(), 0);
      assert.equal(await page.locator('.university-missing-grades').count(), 1);
      const group = page.locator('.programme-group').first();
      await group.locator('summary').click();
      await group.locator('.programme-row').first().waitFor({ state: 'visible' });
      await accessibility('university expanded programmes');
      await group.locator('summary').click();
      report.checks.push('University: collapsed directions, compact expandable rows and one missing-grades form');
    }
    await captureState(name, path);
  }
  async function captureState(name, path = new URL(page.url()).pathname) {
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      for (const viewport of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(viewport);
        await overflow(path);
        if (path === '/universities/SU')
          assert(
            (await page.evaluate(() => document.documentElement.scrollHeight)) < 6000,
            'University page must stay compact',
          );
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
    await page.getByLabel('Парола', { exact: true }).fill('Tvoqtfakul-Demo-2026');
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
  await go('/directions?catalogue=1');
  await page.locator('.catalogue-group').first().waitFor();
  assert.equal(await page.locator('.catalogue-group[open]').count(), 0);
  assert.equal(await page.locator('.quiz-panel').count(), 0);
  assert.equal(await page.locator('.bottom-nav a[aria-current="page"]').count(), 1);
  const groupSummary = page.locator('.catalogue-group > summary').first();
  await groupSummary.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.catalogue-group[open]').count(), 1);
  await page.getByLabel('Търси направление', { exact: true }).fill('Информатика');
  await page.locator('.catalogue-group[open] .direction-card').first().waitFor();
  assert((await page.locator('.catalogue-group[open] .direction-card').count()) > 0);
  await captureState('reading-catalogue-search');
  await page.getByLabel('Търси направление', { exact: true }).fill('НямаТаковаНаправление');
  await page.getByRole('heading', { name: 'Няма намерени направления' }).waitFor();
  await page.getByRole('button', { name: 'Изчисти търсенето', exact: true }).click();
  assert.equal(await page.locator('.catalogue-group[open]').count(), 0);
  await captureState('reading-catalogue');
  report.checks.push(
    'Catalogue: grouped by area, keyboard disclosure, search expands matches, clear restores overview',
  );
  await go('/directions');
  await page.getByRole('button', { name: 'Започни', exact: true }).click();
  await page.locator('.choice-chips button').first().click();
  await page.reload();
  await page.getByRole('button', { name: 'Започни', exact: true }).click();
  assert.equal(await page.locator('.choice-chips button[aria-pressed="true"]').count(), 1);
  for (let i = 0; i < 7; i++) {
    await page.getByRole('button', { name: 'Напред', exact: true }).click();
    await page.locator('.choice-chips button').first().click();
  }
  await page.getByRole('button', { name: 'Покажи посоката', exact: true }).click();
  await page.waitForURL('**/directions?result=1');
  await page.locator('.direction-picks li a').first().waitFor();
  await accessibility('guest discovery results');
  assert.equal(await page.locator('.university-card').count(), 0);
  for (const picks of await page.locator('.direction-picks').all()) {
    const count = await picks.locator('li a').count();
    assert(count > 0 && count <= 3);
  }
  await captureState('polish-test-results');
  report.checks.push('Guest discovery: eight questions, reload persistence, 2–3 programmes per direction');
  // „Какво представлява“ + „Попитай“ (гост, демо двигател) + сравнение.
  await go('/directions/4.6');
  await page.getByRole('heading', { name: 'Какво се учи' }).waitFor();
  await page.getByRole('heading', { name: 'Къде се учи' }).waitFor();
  const sectionNav = page.getByRole('navigation', { name: 'В това направление' });
  for (const anchor of await sectionNav.locator('a').all()) {
    const href = await anchor.getAttribute('href');
    assert.equal(await page.locator(href).count(), 1);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await sectionNav.getByRole('link', { name: 'Къде се учи', exact: true }).click();
  assert.equal(
    await page
      .locator('.where-table tbody tr')
      .first()
      .evaluate((e) => getComputedStyle(e).display),
    'grid',
  );
  await overflow('where-to-study cards at 360');
  await accessibility('where-to-study cards at 360');
  await captureState('polish-direction-profile');
  const curriculum = page.locator('.curriculum-disclosure').first();
  assert(!(await curriculum.evaluate((el) => el.open)));
  await curriculum.locator('summary').focus();
  await page.keyboard.press('Enter');
  await curriculum.locator('table').waitFor();
  const basis = page.locator('.fit-columns details').first();
  await basis.locator('summary').click();
  await basis.locator('.fit-basis').waitFor();
  await captureState('reading-direction-expanded');
  await curriculum.locator('summary').click();
  await basis.locator('summary').click();
  report.checks.push('Direction: curriculum and evidence remain available by keyboard and pointer');
  await page.getByRole('button', { name: /^Попитай за / }).click();
  await page.getByLabel('Твоят въпрос').fill('Колко години се учи?');
  await page.getByRole('button', { name: 'Питай', exact: true }).click();
  await page.locator('.ask-message.assistant .ask-sources a').first().waitFor();
  await accessibility('direction profile with assistant');
  await shot('direction-profile');
  await captureState('polish-assistant-answer');
  report.checks.push('Direction profile, where-to-study table, guest assistant answer with sources');
  await page.getByRole('button', { name: 'Добави за сравнение' }).click();
  await go('/directions/3.6');
  await page.getByRole('button', { name: 'Добави за сравнение' }).click();
  await page.getByRole('link', { name: /^Сравни \(2\/3\)/ }).click();
  await page.waitForURL('**/compare');
  await page.locator('.compare-table th[scope="col"]').nth(2).waitFor();
  await accessibility('compare');
  await shot('compare');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator('.compare-scroll-hint').waitFor({ state: 'visible' });
  const compareScroll = page.locator('.compare-scroll');
  const firstCell = page.locator('.compare-table th').first();
  const beforeX = (await firstCell.boundingBox()).x;
  await compareScroll.evaluate((e) => (e.scrollLeft = 180));
  assert(Math.abs((await firstCell.boundingBox()).x - beforeX) < 2, 'Comparison labels stay in place while scrolling');
  await overflow('comparison at 360');
  await compareScroll.evaluate((e) => (e.scrollLeft = 0));
  await captureState('polish-comparison');
  report.checks.push('Compare two directions as guest');
  await go('/calculator');
  await page.getByLabel('Общ успех от дипломата', { exact: true }).fill('5,80');
  await page.getByLabel('Очаквана оценка на ДЗИ по БЕЛ').fill('5,50');
  await page.getByRole('button', { name: 'Покажи шансовете' }).click();
  await page.locator('.programme-card').first().waitFor();
  await page.waitForLoadState('networkidle');
  await shot('calculator');
  await accessibility('calculator desktop');
  // „Трябват още оценки“ е над колоните: колко са, коя оценка отключва най-много, въвеждане на място.
  const need = page.locator('.need-grades');
  await need.getByRole('heading', { name: /^Трябват още оценки за \d+/ }).waitFor();
  const needTotal = Number((await need.locator('h3').innerText()).match(/\d+/)[0]);
  const firstOption = need.locator('.unlock-row').first();
  const unlocks = Number(await firstOption.locator('.unlock-count strong').innerText());
  assert(unlocks > 0 && unlocks <= needTotal);
  await firstOption.locator('.unlock-count').click();
  await page.getByRole('heading', { name: /^Отключва / }).waitFor();
  assert.equal(await page.locator('#need-grades .programme-card').count(), Math.min(6, unlocks));
  await page.getByRole('button', { name: `Покажи всички (${needTotal})` }).click();
  await firstOption.getByRole('button', { name: /^Въведи / }).click();
  for (const input of await firstOption.locator('input').all()) await input.fill('5,00');
  await firstOption.getByRole('button', { name: 'Изчисли с тези оценки' }).click();
  // Подсказката не обещава повече, отколкото отключва; една оценка може да отключи и други формули.
  const savedNote = need.getByText(/Балът вече се смята за още \d+ специалност/);
  await savedNote.waitFor();
  const unlocked = Number((await savedNote.innerText()).match(/още (\d+)/)[1]);
  assert(unlocked >= unlocks, `unlocked ${unlocked} >= promised ${unlocks}`);
  await need.getByRole('heading', { name: `Трябват още оценки за ${needTotal - unlocked} специалности` }).waitFor();
  await accessibility('calculator after missing grade');
  report.checks.push('Calculator: missing grades summary above columns, filtered list and in-place entry');
  // Гостът не вижда „Моите цели“ и „Моята посока“.
  assert.equal(await page.getByRole('link', { name: 'Моите цели' }).count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Моята посока' }).count(), 0);
  report.checks.push('guest nav has no personal items');
  // Меню по пътя на ученика: „Открий посока“ е първа, календарът е под „Подготовка“.
  const guestNav = await page.locator('.desktop-nav a').allInnerTexts();
  assert.deepEqual(
    guestNav.map((t) => t.trim()),
    ['Открий посока', 'Сравни', 'Каталог'],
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
  report.checks.push('prep tabs');
  // Началната страница дава двата пътя.
  await go('/');
  for (const name of [/Не знам какво да уча/, /Чудя се между няколко неща/, /Търся конкретна специалност/])
    await page.getByRole('link', { name }).first().waitFor();
  assert.match(await page.title(), /^Не знаеш какво да учиш\? Нормално е\. · Твоят факултет$/);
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
  await page.getByText('3 × ДЗИ по БЕЛ + успех от дипломата', { exact: true }).waitFor();
  assert(
    (await page.locator('li').filter({ hasText: 'Обща теория на правото' }).allTextContents()).every((text) =>
      text.includes('семестър'),
    ),
  );
  report.checks.push('Law: score 22,30, breakdown, invert, readable formula and curriculum semesters');
  // Минимумите по години: последната година е числото, всички по-стари са в таблица от най-новата.
  await go('/programmes/pu-matematika-redovna');
  const latestYear = Number((await page.locator('.history-facts dt').first().innerText()).match(/\d{4}/)[0]);
  const olderYears = (await page.locator('.history-table tbody th').allInnerTexts()).map(Number);
  assert(olderYears.length >= 1, 'older minimum years are listed');
  assert.deepEqual(
    [latestYear, ...olderYears],
    [latestYear, ...olderYears].toSorted((a, b) => b - a),
  );
  await accessibility('programme minimum history');
  report.checks.push(`Programme: minimums for ${olderYears.length + 1} years, newest first`);
  await page.goBack();
  await page.waitForLoadState('networkidle');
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
  await page.getByRole('dialog').getByLabel('Имейл', { exact: true }).fill('journey@tvoqtfakul.test');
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
  // Помощникът няма проверена информация → въпрос към общия консултант → „Моите въпроси“.
  await go('/universities/UNWE');
  await page.getByRole('button', { name: /^Попитай за / }).click();
  await page.getByLabel('Твоят въпрос').fill('Кой ще спечели световното по футбол?');
  await page.getByRole('button', { name: 'Питай', exact: true }).click();
  await page.getByText('Нямам проверена информация', { exact: false }).waitFor();
  await page.getByLabel(/^Питай /).fill('Има ли подготвителни курсове за кандидат-студенти?');
  await page.getByRole('button', { name: 'Изпрати въпроса' }).click();
  await page.getByRole('link', { name: 'Моите въпроси' }).last().click();
  await page.waitForURL('**/questions');
  await page.getByText('Има ли подготвителни курсове', { exact: false }).waitFor();
  await accessibility('my questions');
  report.checks.push('Assistant escalation: question to general consultant appears in My questions');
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
    '/compare',
    '/questions',
    '/directions/4.6',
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
  await login('konsultant@tvoqtfakul.test');
  await page.waitForURL('**/consultant');
  await page.getByText('Има ли подготвителни курсове', { exact: false }).waitFor();
  await page.getByLabel('Отговор', { exact: true }).fill('Да, вижте страницата за прием на университета.');
  await page.getByRole('button', { name: 'Изпрати отговора' }).click();
  await page.getByRole('heading', { name: 'Работно време' }).waitFor();
  await shot('consultant');
  await accessibility('consultant dashboard');
  await page.setViewportSize({ width: 360, height: 800 });
  await overflow('consultant');
  await page.setViewportSize({ width: 1440, height: 1100 });
  report.checks.push('Consultant inbox and answer');
  await logout();
  await login('konsultant-chaka@tvoqtfakul.test');
  await page.getByRole('heading', { name: 'Профилът ти чака одобрение' }).waitFor();
  report.checks.push('Pending consultant');
  await logout();
  await login('admin@tvoqtfakul.test');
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
    '/admin/consultants',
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
  await go('/admin/consultants');
  await page.getByRole('button', { name: 'Одобрете', exact: true }).first().click();
  await page.getByText('Няма консултанти с този статус').waitFor();
  report.checks.push('Consultant approval');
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
  const failedPage = browser?.contexts()[0]?.pages()[0];
  if (failedPage) {
    await failedPage.screenshot({ path: 'screenshots/failure.png', fullPage: true });
    report.failurePage = await failedPage.locator('main').innerText();
  }
  throw error;
} finally {
  await mkdir('screenshots', { recursive: true });
  await writeFile('screenshots/verification.json', JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  await new Promise((r) => (server ? server.close(r) : r()));
  fixture.kill('SIGTERM');
  await Promise.race([once(fixture, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
}
