// PDF-ите за турнира: документация (А4, Times New Roman 12, 1.5 реда), презентация (16:9) и диплянка
// (А4 хоризонтално, сгъната на 3). Телефоните, имейлите и паролата НЕ са в git: взимат се от JSON файл
// извън хранилището (по подразбиране ../tvoqtfakul-lichni-danni.json спрямо хранилището, или DANNI=…).
//   node docs/turnir/build-pdf.mjs [изходна папка]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = resolve(process.argv[2] ?? join(homedir(), 'Desktop', 'Tvoqtfakul-Drive'));
const danniPath = process.env.DANNI ?? join(root, '..', 'tvoqtfakul-lichni-danni.json');
const danni = existsSync(danniPath) ? JSON.parse(readFileSync(danniPath, 'utf8')) : {};
if (!existsSync(danniPath)) console.warn(`Няма ${danniPath}: личните данни остават като [поле].`);
mkdirSync(out, { recursive: true });

const file = (p) => pathToFileURL(join(here, p)).href;
const fontDir = join(root, 'node_modules/@fontsource-variable/inter/files');
const INTER = `@font-face{font-family:Inter;font-weight:100 900;src:url(${pathToFileURL(join(fontDir, 'inter-cyrillic-wght-normal.woff2')).href}) format('woff2');unicode-range:U+0400-04FF}
@font-face{font-family:Inter;font-weight:100 900;src:url(${pathToFileURL(join(fontDir, 'inter-latin-wght-normal.woff2')).href}) format('woff2')}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => danni[k] ?? `[${k}]`);

/** Малко markdown → HTML: заглавия, абзаци, списъци, таблици, картинки, код. */
function md2html(md) {
  const inline = (t) =>
    esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s)<]+)/g, '$1<a href="$2">$2</a>');
  const lines = md.replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    if (l.startsWith('```')) {
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      html.push(`<pre>${esc(code.join('\n'))}</pre>`);
      i++;
      continue;
    }
    const h = l.match(/^(#{1,3}) (.*)/);
    if (h) {
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      i++;
      continue;
    }
    const img = l.match(/^!\[([^\]]*)\]\(([^)]+)\)/);
    if (img) {
      html.push(`<figure><img src="${file(img[2])}"><figcaption>${inline(img[1])}</figcaption></figure>`);
      i++;
      continue;
    }
    if (l.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) if (!/^\|\s*-/.test(lines[i])) rows.push(lines[i]);
      const cells = (r) =>
        r
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => inline(c.trim()));
      html.push(
        `<table><thead><tr>${cells(rows[0])
          .map((c) => `<th>${c}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .slice(1)
          .map(
            (r) =>
              `<tr>${cells(r)
                .map((c) => `<td>${c}</td>`)
                .join('')}</tr>`,
          )
          .join('')}</tbody></table>`,
      );
      continue;
    }
    const li = l.match(/^(-|\d+\.) (.*)/);
    if (li) {
      const tag = li[1] === '-' ? 'ul' : 'ol';
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(-|\d+\.) (.*)/);
        if (m) items.push(m[2]);
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += ' ' + lines[i].trim();
        else break;
        i++;
      }
      html.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${tag}>`);
      continue;
    }
    const para = [];
    for (; i < lines.length && lines[i].trim() && !/^(#|\||```|!\[|- |\d+\. )/.test(lines[i]); i++)
      para.push(lines[i].trim());
    html.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return html.join('\n');
}

const browser = await chromium.launch();
async function pdf(name, html, opts) {
  const tmp = join(out, `.${name}.html`);
  writeFileSync(tmp, html);
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  const buf = await page.pdf({ printBackground: true, preferCSSPageSize: true, ...opts });
  writeFileSync(join(out, name), buf);
  const pages = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(`${name}: ${pages} стр.`);
  await page.close();
  const { unlinkSync } = await import('node:fs');
  unlinkSync(tmp);
  return pages;
}

// ── 1. Документация ────────────────────────────────────────────────────────────────────────────────
const doc = md2html(fill(readFileSync(join(here, 'dokumentaciya.md'), 'utf8')));
const docPages = await pdf(
  'Tvoqtfakul-dokumentaciya.pdf',
  `<!doctype html><html lang="bg"><meta charset="utf-8"><style>
@page{size:A4;margin:2cm 2cm 2.2cm}
body{font:12pt/1.5 'Times New Roman',Times,serif;color:#000;text-align:justify;hyphens:auto;margin:0}
h1{font-size:17pt;text-align:center;margin:0 0 2pt}
h1+p.sub{text-align:center;margin:0 0 8pt;font-size:11pt}
h2{font-size:12.5pt;margin:10pt 0 2pt;break-after:avoid}
h3{font-size:12pt;margin:8pt 0 2pt;break-after:avoid}
p{margin:0 0 4pt}
p:has(+table),p:has(+ul),p:has(+ol),p:has(+pre){break-after:avoid}
ul,ol{margin:0 0 4pt;padding-left:18pt}
li{margin:0}
table{width:100%;border-collapse:collapse;margin:4pt 0 6pt;font-size:11pt;line-height:1.25;text-align:left}
tr{break-inside:avoid}
th,td{border:0.6pt solid #555;padding:2pt 4pt;vertical-align:top}
th{background:#eee}
code{font:10pt 'Courier New',monospace}
pre{font:10pt/1.3 'Courier New',monospace;background:#f3f3f3;padding:4pt 6pt;margin:2pt 0 6pt;white-space:pre-wrap}
figure{margin:6pt 0;text-align:center;break-inside:avoid}
figure img{width:94%}
figcaption{font-style:italic;font-size:11pt}
a{color:#000;text-decoration:none}
</style><body>${doc.replace('</h1>', '</h1><p class="sub">Национален есенен турнир по информационни технологии „Джон Атанасов“ 2026 · Документация</p>')}</body></html>`,
  {
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="width:100%;text-align:center;font:9pt Times New Roman"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  },
);
if (docPages > 5) console.warn(`ВНИМАНИЕ: документацията е ${docPages} стр. (позволени ≤ 5).`);

// ── 2. Презентация ─────────────────────────────────────────────────────────────────────────────────
const LOGO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"/><path d="m16 8-3 5-5 3 3-5 5-3" fill="currentColor"/></svg>`;
const shot = (n, cls = '') => `<img class="shot ${cls}" src="${file(`snimki/prezentaciya/${n}.png`)}">`;
const qr = readFileSync(join(here, 'snimki/qr-tvoqtfakul.svg'), 'utf8');
const AUTHORS = 'Георги Миразчиев и Даниел Соколов · 12 клас, ПМГ „Константин Величков“, Пазарджик';
const slide = (n, title, body, cls = '') =>
  `<section class="slide ${cls}"><header><span class="eyebrow">${n}</span><h2>${title}</h2></header><div class="body">${body}</div><footer><span class="brand">${LOGO}твоят факултет.</span><span>tvoqtfakul.tech</span></footer></section>`;
const stat = (num, text, src = '') =>
  `<div class="stat"><b>${num}</b><p>${text}</p>${src ? `<small>${src}</small>` : ''}</div>`;
const fig = (img, cap) => `<figure>${img}<figcaption>${cap}</figcaption></figure>`;

const slides = [
  `<section class="slide title"><div class="logo">${LOGO}<span>твоят факултет.</span></div>
   <h1>Не знаеш какво да учиш?<br>Нормално е.</h1>
   <p class="lead">Уеб система, която води кандидат-студента от „не знам“ до конкретна специалност и университет.</p>
   <div class="who"><p><b>${AUTHORS}</b></p><p>Ръководител: Недялка Панева, старши учител по информатика и ИТ</p>
   <p>Национален есенен турнир по ИТ „Джон Атанасов“ 2026 · tvoqtfakul.tech</p></div></section>`,
  slide(
    'Проблемът',
    'Изборът е труден и няма кой да помогне',
    `<div class="stats four">
    ${stat('53 000+', 'зрелостници на ДЗИ по БЕЛ всяка година', 'МОН, 2026')}
    ${stat('1 от 3', '15-годишни в България не знаят каква професия искат', 'OECD, PISA 2018')}
    ${stat('&lt; 40%', 'са говорили с кариерен консултант (ОИСР: 50%)', 'OECD, EDU/WKP(2021)5')}
    ${stat('25,8%', 'от младите висшисти работят на място без нужда от диплома (ЕС: 21,3%)', 'Eurostat, 2025')}</div>
    <p class="note">Информацията е разпокъсана: 8 университета, 420 специалности, 138 различни формули за бал, десетки документи.</p>`,
  ),
  slide(
    'Нашата анкета',
    '17 ученици от 10–12 клас, 25–26.11.2026',
    `<div class="stats four">
    ${stat('1 / 17', 'знае конкретната специалност, която ще кандидатства')}
    ${stat('12 / 17', 'не са говорили с кариерен консултант')}
    ${stat('1 / 17', 'може сам да си сметне бала')}
    ${stat('9 / 17', 'искат тест, който предлага специалности и обяснява защо')}</div>
    <p class="note">Най-важни при избора: интересът (11 от 17) и работата след това (11 от 17). 12 от 17 биха ползвали такъв сайт (оценка 4–5).</p>`,
  ),
  slide(
    'Какво има сега',
    'Всяко решение покрива само парче',
    `<div class="cols three">
    <div class="card"><h3>Калкулатори на университетите</h3><p>Смятат бала само за своя университет. Не казват какво се учи.</p></div>
    <div class="card"><h3>Класации</h3><p>Общи числа за университетите, не помагат да избереш посока.</p></div>
    <div class="card"><h3>Тестове за кариера</h3><p>Предлагат професия, но не казват къде и как се учи у нас.</p></div></div>
    <p class="big-note">Няма място, което да води от „не знам“ до конкретна специалност, университет и бал.</p>`,
  ),
  slide(
    'Демо 1',
    '„Не знам какво да уча“',
    `<div class="gallery">
    ${fig(shot('landing'), 'Три входа според това къде си')}
    ${fig(shot('result'), 'Тест от 8 въпроса → направления с „Защото…“ и 2–3 специалности')}
    ${fig(shot('where'), '„Какво представлява“ и „Къде се учи“: такса, общежитие, работа, Еразъм+')}</div>`,
  ),
  slide(
    'Демо 2',
    'Сравни и попитай',
    `<div class="gallery">
    ${fig(shot('compare'), 'До 3 направления едно до друго, само факти с източник')}
    ${fig(shot('ask'), '„Попитай“: отговор само по данните, с линк към източника')}
    ${fig(shot('escalate'), 'Няма данни → „Нямам проверена информация“ → въпрос към консултант')}</div>`,
  ),
  slide(
    'Демо 3',
    'Консултант и администратор',
    `<div class="gallery">
    ${fig(shot('consultant'), 'Кутия на консултанта: въпроси, работно време, „На линия сега“')}
    ${fig(shot('admin-consultants'), 'Админ одобрява консултант по служебен имейл и доказателство')}
    ${fig(shot('admin-audit'), 'Одитен дневник: кой, кога, от кой IP, преди/след')}</div>`,
  ),
  slide(
    'Архитектура',
    'Разпределена система, REST между услугите',
    `<div class="arch">
    <div class="box client">Браузър<br><small>React SPA, телефон и десктоп</small></div><div class="arrow">→</div>
    <div class="box">Caddy<br><small>HTTPS, CSP, HSTS</small></div><div class="arrow">→</div>
    <div class="stack"><div class="box">web<br><small>интерфейс за 4 роли</small></div>
      <div class="box accent">api · Fastify<br><small>акаунти, тест, профили, сравнение, AI, консултанти, админ</small></div>
      <div class="box">bal · микроуслуга<br><small>420 специалности, език за формули, публично API</small></div></div>
    <div class="arrow">→</div>
    <div class="stack"><div class="box">PostgreSQL<br><small>потребители, въпроси, одит</small></div><div class="box">Anthropic API<br><small>Claude Haiku, таван 10 €/мес.</small></div></div></div>
    <p class="note">Docker Compose · GitHub Actions: тестове при всяка промяна → автоматично пускане → при грешка връщане на предишната версия.</p>`,
  ),
  slide(
    'AI, който не измисля',
    'Отговаря само по проверени данни',
    `<div class="flow">
    <div class="step"><b>1</b>Въпрос на ученика</div>
    <div class="step"><b>2</b>Търсене в ~950 проверени откъса (idf + стемер за български, университети и градове)</div>
    <div class="step"><b>3</b>Claude Haiku вижда само намереното и отговаря в JSON с номера на източниците</div>
    <div class="step"><b>4</b>Невалиден цитат се изхвърля; няма данни → „Нямам проверена информация“ → консултант</div></div>
    <div class="cols three small"><div class="card"><h3>Контролиран разход</h3><p>Таван 10 € на месец; гост 20 въпроса на ден.</p></div>
    <div class="card"><h3>Работи и без ключ</h3><p>Локален двигател отговаря само ако откъсът покрива ≥ 60% от думите.</p></div>
    <div class="card"><h3>Лични данни</h3><p>Разговорът се изтрива след 6 часа.</p></div></div>`,
  ),
  slide(
    'Данни с източник',
    'Всеки факт е с линк и дата',
    `<div class="stats five">
    ${stat('38', 'профила на направления: какво се учи, работа, реализация')}
    ${stat('8', 'университета: такси, общежития, учене и работа, Еразъм+')}
    ${stat('420', 'специалности с формула за бал')}
    ${stat('411 / 413', 'формули потвърдени автоматично спрямо официалния максимум')}
    ${stat('2,26 т.', 'средна грешка на прогнозата (155 двойки години, ПУ)')}</div>
    <p class="note">При противоречие между източници показваме „няма данни“, не измисляме. „За кого е подходящо“ е обозначено като наше обобщение с основание.</p>`,
  ),
  slide(
    'Сигурност и лични данни',
    'Защита на всяко ниво',
    `<div class="grid4">
    <div class="card"><h3>Пароли</h3><p>argon2id</p></div><div class="card"><h3>Сесия</h3><p>httpOnly бисквитка, SameSite</p></div>
    <div class="card"><h3>CSRF</h3><p>задължителна заглавка + проверка на произхода</p></div><div class="card"><h3>Лимити</h3><p>вход, помощник по бисквитка и IP</p></div>
    <div class="card"><h3>Заглавки</h3><p>CSP script-src 'self', HSTS</p></div><div class="card"><h3>Одит</h3><p>всяко действие на консултант и админ</p></div>
    <div class="card"><h3>Блокиране</h3><p>сесиите спират веднага</p></div><div class="card"><h3>GDPR</h3><p>износ и изтриване на данните</p></div></div>`,
  ),
  slide(
    'Качество',
    'Проверено автоматично',
    `<div class="stats four">
    ${stat('197', 'автоматични теста (Vitest, PostgreSQL в паметта)')}
    ${stat('axe', 'достъпност на всички екрани, телефон и десктоп, светъл и тъмен режим')}
    ${stat('CI', 'типове, тестове, Docker образи и системен тест при всяка промяна')}
    ${stat('↺', 'автоматично пускане със smoke тест и връщане при грешка')}</div>
    <p class="note">OpenAPI документация на API-то · нощни резервни копия · GPL-3.0 · github.com/ItzGosho/tvoqtfakul</p>`,
  ),
  slide(
    'Резултати и развитие',
    'Какво направихме и какво следва',
    `<div class="cols two">
    <div class="card"><h3>Готово</h3><ul><li>Онлайн система на tvoqtfakul.tech</li><li>Тест с обяснени препоръки</li><li>38 проверени профила, 8 университета</li><li>Сравнение и AI помощник само по данните</li><li>Връзка с кариерни консултанти</li><li>Калкулатор на бала за 413 специалности</li></ul></div>
    <div class="card"><h3>Следва</h3><ul><li>Пилот в училища с ученици и консултанти</li><li>Истински консултанти от университетите</li><li>Профили и за останалите 14 направления</li><li>Още университети, вкл. частни и чуждестранни</li><li>Известия по имейл за отговори и срокове</li></ul></div></div>`,
  ),
  `<section class="slide title end"><div class="logo">${LOGO}<span>твоят факултет.</span></div>
   <h1>Благодарим!</h1><div class="end-row"><div class="qr">${qr}</div><div>
   <p class="url">tvoqtfakul.tech</p><p>Тестови акаунти: uchenik@, konsultant-su@, admin@tvoqtfakul.test<br>(паролата е в документацията)</p>
   <p>Код: github.com/ItzGosho/tvoqtfakul</p><p class="who-s">${AUTHORS}<br>Ръководител: Недялка Панева</p></div></div></section>`,
];
await pdf(
  'Tvoqtfakul-prezentaciya.pdf',
  `<!doctype html><html lang="bg"><meta charset="utf-8"><style>${INTER}
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,system-ui,sans-serif;color:#1d2d27}
.slide{width:1280px;height:720px;padding:46px 64px 0;position:relative;overflow:hidden;break-after:page;background:#f6f8f7;display:flex;flex-direction:column}
.slide header{margin-bottom:10px}
.eyebrow{font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#25624e}
h2{font-size:40px;line-height:1.1;margin:6px 0 0;letter-spacing:-.02em}
footer{position:absolute;left:64px;right:64px;bottom:22px;display:flex;justify-content:space-between;font-size:14px;color:#63716a}
.brand{display:flex;align-items:center;gap:6px;font-weight:750;color:#22352e}
.brand svg{width:18px;height:18px;color:#25624e}
.stats{display:grid;gap:18px}.stats.four{grid-template-columns:repeat(4,1fr)}.stats.five{grid-template-columns:repeat(5,1fr)}
.stat{background:#fff;border:1px solid #dde5df;border-radius:18px;padding:26px 22px}
.stat b{display:block;font-size:50px;line-height:1;color:#25624e;letter-spacing:-.03em;margin-bottom:12px}
.stats.five .stat b{font-size:40px}
.stat p{font-size:21px;line-height:1.35;margin:0}.stat small{display:block;margin-top:10px;font-size:13px;color:#63716a}
.note{font-size:21px;line-height:1.45;color:#3c4d45;margin:26px 0 0;max-width:1100px}
.big-note{font-size:28px;font-weight:700;line-height:1.3;color:#25624e;margin:34px 0 0}
.cols{display:grid;gap:18px}.cols.two{grid-template-columns:1fr 1fr}.cols.three{grid-template-columns:repeat(3,1fr)}
.card{background:#fff;border:1px solid #dde5df;border-radius:16px;padding:22px 24px}
.card h3{margin:0 0 8px;font-size:22px;color:#25624e}.card p,.card li{font-size:21px;line-height:1.4;margin:0}
.card ul{margin:0;padding-left:22px}.card li{margin-bottom:6px}
.cols.small{margin-top:22px}.cols.small .card{padding:16px 20px}.cols.small h3{font-size:18px}.cols.small p{font-size:16px}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.grid4 .card{padding:20px}
.body{flex:1;display:flex;flex-direction:column;justify-content:center;padding-bottom:64px;min-height:0}
.gallery{display:grid;gap:14px 22px;grid-template-columns:1.62fr 1fr;grid-template-rows:1fr 1fr;height:100%}
.gallery figure:first-child{grid-row:1/3}
figure{margin:0;display:flex;flex-direction:column;min-height:0}
.shot{width:100%;flex:1;min-height:0;object-fit:cover;object-position:top left;border-radius:12px;border:1px solid #cfd8d3;box-shadow:0 6px 20px #1d2d2714;background:#fff}
figcaption{font-size:17px;line-height:1.3;margin-top:8px;color:#22352e;flex:none}
.arch{display:flex;align-items:center;gap:12px}
.box{background:#fff;border:2px solid #25624e;border-radius:14px;padding:14px 16px;font-size:20px;font-weight:700;text-align:center;color:#1d2d27}
.box small{display:block;font-weight:500;font-size:14px;color:#3c4d45;margin-top:4px;line-height:1.3}
.box.accent{background:#25624e;color:#fff}.box.accent small{color:#e4ede7}.box.client{border-style:dashed}
.stack{display:flex;flex-direction:column;gap:12px;flex:1}
.arrow{font-size:30px;color:#25624e;font-weight:700}
.flow{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.step{background:#fff;border:1px solid #dde5df;border-left:6px solid #25624e;border-radius:12px;padding:18px 20px;font-size:20px;line-height:1.35}
.step b{display:block;font-size:30px;color:#25624e;margin-bottom:6px}
.title{background:#1b4c3c;color:#fff;justify-content:center;padding:64px 90px}
.title .logo{display:flex;align-items:center;gap:14px;font-size:44px;font-weight:800;letter-spacing:-.04em;color:#fff}
.title .logo svg{width:52px;height:52px;color:#9bd2b5}
.title h1{font-size:72px;line-height:1.05;letter-spacing:-.03em;margin:36px 0 18px}
.title .lead{font-size:26px;line-height:1.4;max-width:900px;color:#d8e8de;margin:0}
.who{margin-top:44px;font-size:19px;line-height:1.5;color:#d8e8de}.who p{margin:0}.who b{color:#fff}
.end-row{display:flex;gap:46px;align-items:center}
.qr{background:#fff;border-radius:18px;padding:18px;width:240px;height:240px}.qr svg{width:100%;height:100%}
.end .url{font-size:46px;font-weight:800;color:#fff;margin:0 0 14px}.end p{font-size:20px;line-height:1.5;color:#d8e8de;margin:0 0 10px}
.end .who-s{margin-top:18px;font-size:17px}
</style><body>${slides.join('\n')}</body></html>`,
);

// ── 3. Диплянка (А4 хоризонтално, 2 страни × 3 панела) ────────────────────────────────────────────
const phone = (n) => `<img class="phone" src="${file(`snimki/${n}.png`)}">`;
await pdf(
  'Tvoqtfakul-diplyanka.pdf',
  `<!doctype html><html lang="bg"><meta charset="utf-8"><style>${INTER}
@page{size:297mm 210mm;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,system-ui,sans-serif;color:#1d2d27}
.sheet{width:297mm;height:210mm;display:grid;grid-template-columns:repeat(3,99mm);break-after:page}
.panel{padding:11mm 9mm 9mm;position:relative;overflow:hidden;background:#f6f8f7}
.panel+.panel{border-left:0.2mm dashed #c8d3cc}
.dark{background:#1b4c3c;color:#fff}
h2{font-size:17pt;line-height:1.15;margin:0 0 4mm;letter-spacing:-.02em;color:#25624e}
.dark h2{color:#fff}
p,li{font-size:10.3pt;line-height:1.45;margin:0 0 2.4mm}
ul,ol{padding-left:5mm;margin:0}
.logo{display:flex;align-items:center;gap:2.5mm;font-size:19pt;font-weight:800;letter-spacing:-.04em}
.logo svg{width:9mm;height:9mm;color:#9bd2b5}
.cover h1{font-size:22pt;line-height:1.08;letter-spacing:-.03em;margin:7mm 0 4mm}
.cover .lead{font-size:10.5pt;color:#d8e8de}
.phone{display:block;width:44mm;border-radius:4mm;border:0.6mm solid #0f2e24;box-shadow:0 2mm 5mm #0003}
.cover .phone{position:absolute;right:8mm;bottom:9mm;width:42mm}
.cover .qr{position:absolute;left:9mm;bottom:9mm;width:34mm;background:#fff;border-radius:3mm;padding:2.5mm}
.cover .qr svg{width:100%;height:auto;display:block}
.cover .qr small{display:block;text-align:center;font-size:7.5pt;font-weight:700;color:#1b4c3c;margin-top:1mm}
.big{font-size:11pt;font-weight:700;line-height:1.35;color:#25624e}
.num{display:grid;grid-template-columns:23mm 1fr;gap:2mm;align-items:baseline;margin-bottom:3.2mm}.num b{font-size:17pt;color:#25624e;white-space:nowrap;letter-spacing:-.02em}
.num span{font-size:10pt;line-height:1.35}
small.src{display:block;font-size:7.4pt;color:#63716a;margin-top:3mm}
.phones{display:flex;gap:4mm;justify-content:center;margin-top:5mm}.phones .phone{width:38mm}
.badge{display:inline-block;background:#e4efe8;color:#1b4c3c;font-weight:700;font-size:8.5pt;border-radius:10mm;padding:1mm 3mm;margin:0 1mm 1.5mm 0}
.foot{position:absolute;left:9mm;right:9mm;bottom:8mm;font-size:8pt;line-height:1.4;color:#3c4d45}
.dark .foot{color:#d8e8de}
</style><body>
<div class="sheet">
  <div class="panel"><h2>Пробвай сега</h2>
    <p>Отвори <b>tvoqtfakul.tech</b> от телефона. Без регистрация: тест, профили, сравнение и „Попитай“.</p>
    <div class="phones">${phone('telefon-vhodove')}${phone('telefon-napravlenie')}</div>
    <p style="margin-top:5mm"><span class="badge">8 въпроса</span><span class="badge">38 направления</span><span class="badge">8 университета</span><span class="badge">420 специалности</span></p></div>
  <div class="panel"><h2>Проверено, не измислено</h2>
    <ul><li>Всеки факт е от официален източник, с линк и дата на проверка.</li>
    <li>AI не измисля: ако няма данни, казва „Нямам проверена информация“.</li>
    <li>Разговорът с помощника се изтрива след 6 часа.</li>
    <li>Тестът е без регистрация; консултантът вижда само малкото ти име.</li></ul>
    <div class="foot"><b>Георги Миразчиев и Даниел Соколов</b><br>12 клас, ПМГ „Константин Величков“, Пазарджик<br>Ръководител: Недялка Панева<br><br>Национален есенен турнир по ИТ „Джон Атанасов“ 2026</div></div>
  <div class="panel dark cover"><div class="logo">${LOGO}<span>твоят факултет.</span></div>
    <h1>Не знаеш какво да учиш?<br>Нормално&nbsp;е.</h1>
    <p class="lead">От „не знам“ до конкретна специалност и университет.</p>
    <div class="qr">${qr}<small>tvoqtfakul.tech</small></div>${phone('telefon-rezultat')}</div>
</div>
<div class="sheet">
  <div class="panel"><h2>Проблемът</h2>
    <p class="big">Само 1 от 17 ученици в нашата анкета знае конкретната специалност, която ще кандидатства.</p>
    <div class="num"><b>12/17</b><span>не са говорили с кариерен консултант</span></div>
    <div class="num"><b>1 от 3</b><span>15-годишни в България не знаят каква професия искат (ОИСР)</span></div>
    <div class="num"><b>25,8%</b><span>от младите висшисти работят на място, за което не е нужна диплома (Eurostat, 2025)</span></div>
    <div class="num"><b>420</b><span>специалности в 8 университета, информацията е в десетки документи</span></div>
    <small class="src">Анкета: 17 ученици от 10–12 клас, 25–26.11.2026.</small></div>
  <div class="panel"><h2>Какво прави Твоят факултет</h2>
    <ol><li><b>Не знам какво да уча.</b> Тест от 8 въпроса → направленията, които ти пасват, защо, и 2–3 специалности за всяко.</li>
    <li><b>Какво представлява?</b> Какво се учи, колко години, какво се работи после, за кого е подходящо.</li>
    <li><b>Къде се учи?</b> Университети, такси, общежития, учене и работа, Еразъм+. Всеки факт с източник.</li>
    <li><b>Чудя се между няколко неща.</b> Сравни до 3 направления или специалности едно до друго.</li>
    <li><b>Кандидатстване.</b> Калкулатор на бала за 413 специалности, втори ДЗИ, план за БЕЛ и календар.</li></ol>
    <p style="margin-top:3mm">Без регистрация. Профил ти трябва само за да запазиш посоките си и да питаш консултант.</p></div>
  <div class="panel"><h2>Попитай</h2>
    <ul><li><b>AI помощник</b>, който отговаря само по проверените данни на сайта и посочва източника.</li>
    <li>Не знае? Казва го и те свързва с <b>кариерен консултант</b> от университета, с общ консултант или с официалния контакт за прием.</li>
    <li><b>За кариерни консултанти:</b> регистрирай се със служебния си имейл, задай работно време и отговаряй на кандидат-студентите. Безплатно.</li></ul>
    <div class="phones">${phone('telefon-popitai')}</div></div>
</div></body></html>`,
);
await browser.close();
console.log(`Готово → ${out}`);
