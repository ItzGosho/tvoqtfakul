# API договор за интерфейса (apps/web)

Документ за този, който пише интерфейса (Vite + React SPA в `apps/web`). Сървърната част е готова и тествана;
тук е всичко, нужно за екраните. Пълната машинно четима схема (OpenAPI 3) е на:

- основно API: `GET /api/docs/json` (UI: `/api/docs`)
- услуга за бал: `GET /bal/docs/json` локално `http://localhost:4001/docs/json` (UI: `/docs`)

Типове за TypeScript могат да се генерират: `npx openapi-typescript http://localhost:4000/api/docs/json -o src/api/tvoqtfakul.d.ts`.

---

## 1. Адреси и локална разработка

В продукция всичко е на един домейн зад Caddy:

| Път | Отива към | Какво е |
|---|---|---|
| `/api/*` | `api:4000` | акаунти, профил, класове, админ, AI, календар, БЕЛ |
| `/bal/*` | `bal:4001` (без префикса `/bal`) | калкулатор за бал, публичен, без вход |
| всичко друго | `apps/web/dist` | SPA; непознати пътища → `index.html` |

Локално (`npm run dev` в `services/api` и `services/bal`) сложи прокси във `vite.config.ts`:

```ts
server: {
  proxy: {
    '/api': 'http://localhost:4000',
    '/bal': { target: 'http://localhost:4001', rewrite: (p) => p.replace(/^\/bal/, '') },
  },
},
```

`apps/web/package.json` трябва да се казва `"name": "@tvoqtfakul/web"` и да има скрипт `build`, който пише в `apps/web/dist`;
Docker образът на Caddy го сглобява автоматично (`infra/caddy/Dockerfile`).

**Content-Security-Policy** в продукция: `script-src 'self'`, `connect-src 'self'`, без inline скриптове,
без външни шрифтове/CDN. Всичко трябва да е в бъндъла.

## 2. Вход, сесия, CSRF

- Сесията е **httpOnly бисквитка** `tvoqtfakul_session` (7 дни). JavaScript не я вижда и не трябва да я пипа.
  Не пази токени в `localStorage`.
- Понеже всичко е на един произход, `fetch` праща бисквитката сам (`credentials: 'same-origin'` е по подразбиране).
- **Всяка** `POST`/`PUT`/`DELETE` към `/api/*` трябва да има заглавка `X-Requested-With: tvoqtfakul`, иначе 403.
- Кой е влязъл: `GET /api/auth/me` → `200 { user }` или `401`. Извикай при старт на приложението.
- При `401` от защитен маршрут → към екрана за вход.

Минимален клиент:

```ts
export class ApiError extends Error {
  constructor(public status: number, public body: { message: string; fields?: { field: string; problem: string }[] }) {
    super(body.message);
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && { 'x-requested-with': 'tvoqtfakul' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data ?? { message: res.statusText });
  return data as T;
}
```

## 3. Грешки

Всички грешки имат еднаква форма; `message` е на български и може да се покаже директно:

```json
{ "statusCode": 400, "error": "Bad Request", "message": "Невалидни данни: body/grades/DZI:BEL must be <= 6",
  "fields": [{ "field": "body/grades/DZI:BEL", "problem": "must be <= 6" }] }
```

| Код | Кога | Какво да направи UI |
|---|---|---|
| 400 | невалидни данни (има `fields`) | подчертай полетата |
| 401 | не е влязъл / грешна парола | към вход / съобщение |
| 403 | няма права, неодобрен учител, CSRF, изключен флаг | съобщението |
| 404 | няма такъв ресурс | |
| 409 | дублиран имейл; интервюто е приключило; паралелна заявка | съобщението / презареди |
| 422 | семантична грешка (непозната специалност, формула не минава проверката, няма съгласие) | съобщението |
| 429 | лимит на заявките / на AI интервютата за деня | „опитай по-късно“ |
| 503 | услугата за бал не отговаря; функцията е изключена с флаг | банер „временно недостъпно“ |

## 4. Оценки: формат на ключовете

Оценките са обект `ключ → число 2.00–6.00`:

| Ключ | Значение |
|---|---|
| `DZI:BEL` | ДЗИ по БЕЛ (задължителен; **очаквана** оценка, ако още не е положен) |
| `DZI:MATH`, `DZI:ENG`, … | втори ДЗИ, **общообразователна** подготовка |
| `DZI2:MATH`, … | втори ДЗИ, **профилирана** подготовка (по-високо ниво) |
| `DIP:AVG` | общ успех от дипломата |
| `DIP:MATH`, `DIP:BEL`, … | оценка от дипломата по предмет |
| `EXAM:BIO`, `EXAM:KSI_MATH`, … | кандидатстудентски изпит на университета |

Кодове на предмети за втори ДЗИ (с имена за падащо меню): `ENG` Английски, `GER` Немски, `FRA` Френски,
`ESP` Испански, `ITA` Италиански, `RUS` Руски, `MATH` Математика, `BIO` Биология, `CHEM` Химия, `PHYS` Физика,
`HIST` История, `GEO` География, `PHIL` Философия, `INF` Информатика, `IT` Информационни технологии.
(Същият списък с имена идва от `POST /bal/v1/second-dzi` в полето `name`.)

**Какво да питаш (решение Q10):** задължително само `DIP:AVG` и `DZI:BEL`; после втори ДЗИ с ниво
(общообразователна → `DZI:X`, профилирана → `DZI2:X`). Всичко друго се пита **при нужда**: когато специалност
върне `missing`, покажи „За тази специалност ни трябва още: …“ и поле за всяка липсваща оценка.
`missing` е списък от групи `{ anyOf: [ключове] }` — стига една оценка от групата.

## 5. Колоните (класификация)

| `column` | Етикет | Значение |
|---|---|---|
| `in` | **Влизаш** | балът ≥ минимума от 1-во класиране за последната година (държавна поръчка) |
| `close` | **На косъм** | под него, но в рамките на грешката на прогнозата (`margin` ≈ 2.26 т.) от най-ниския минимум |
| `out` | **Нереалистично** | по-далеч |
| `unknown` | **Няма данни** | университетът не публикува минимуми; покажи бала без оценка |

Други полета: `gapToIn` (колко точки не достигат; отрицателно = над минимума), `paidIn` (влизаш ли платено;
`null` = няма данни), `thresholds.year` (от коя година е минимумът), `breakdown` (от какво е съставен балът —
покажи го, журито го харесва). **Задължителен текст под резултатите:** „Прогноза по миналогодишни минимуми,
не гаранция за прием. Източник: …“ + линк `source.url` на специалността.

Ако полът не е въведен, сравняваме с по-високия от минимумите за мъже/жени (по-предпазливо).

---

## 6. Услуга за бал (`/bal/v1/*`, без вход)

| Метод и път | Тяло | Връща | Екран |
|---|---|---|---|
| `GET /bal/v1/universities` | – | `[{ code, name, programmes, publishesMinimums }]` | филтър |
| `GET /bal/v1/programmes?uni=SU&q=право` | – | `[ProgrammeSummary]` | търсене |
| `GET /bal/v1/programmes/:id` | – | детайл: `formulaText`, `expr`, `minimums[]`, `source{url,note}`, `variables[]`, `notes` | страница на специалност |
| `POST /bal/v1/match` | `{ grades, gender?, unis? }` | `{ margin, in[], close[], out[], unknown[], notEligible[] }` | **калкулатор (главният екран)** |
| `POST /bal/v1/programmes/:id/evaluate` | `{ grades, gender? }` | `Assessment` | детайл с бала |
| `POST /bal/v1/programmes/:id/invert` | `{ grades, gender?, target? }` | `{ target, options[{ key, current, status, grade }] }` | „Какво ми трябва?“ |
| `POST /bal/v1/second-dzi` | `{ grades, grade, gender?, targets? }` | `{ total, rows[] }` | сравнение на втори ДЗИ |
| `POST /bal/v1/evaluate-batch` | `{ grades, gender?, ids[] }` | `{ margin, results[] }` | (ползва се от api) |
| `GET /bal/v1/accuracy` | – | `{ pairs, mae, median, within1, … }` | „Как работи прогнозата“ (`/how-it-works`) |

`ProgrammeSummary`:
```json
{ "id": "su-pravo-redovna", "uni": "SU", "name": "Право", "faculty": "Юридически факултет", "form": "редовна",
  "year": 2026, "maxBal": 24, "hasMinimums": true, "computable": true, "edited": false }
```

`Assessment` (`POST /bal/v1/programmes/su-pravo-redovna/evaluate` с `{"grades":{"DZI:BEL":5.5,"DIP:AVG":5.8}}`):
```json
{ "programme": { "id": "su-pravo-redovna", "...": "..." }, "bal": 22.3, "column": "close",
  "thresholds": { "year": 2025, "round1": 23.67, "floor": 23.4 }, "paidIn": false, "gapToIn": 1.37,
  "breakdown": [ { "key": "DZI:BEL", "grade": 5.5, "coef": 3, "points": 16.5 },
                 { "key": "DIP:AVG", "grade": 5.8, "coef": 1, "points": 5.8 } ] }
```
Ако липсват оценки: `{ "programme": {…}, "bal": null, "column": null, "missing": [{ "anyOf": ["DIP:MATH"] }] }`.

`invert` — пример за Компютърни науки (СУ) с `{"grades":{"DIP:MATH":6,"DIP:AVG":5.5}}`:
```json
{ "target": 21.18, "options": [
  { "key": "DZI:MATH",  "current": null, "status": "needed", "grade": 4.68 },
  { "key": "DZI:INF",   "current": null, "status": "needed", "grade": 4.68 },
  { "key": "DZI2:MATH", "current": null, "status": "needed", "grade": 5.52 } ] }
```
Покажи: „Трябва ти поне 4.68 на ДЗИ по математика (или 4.68 по информатика)“. `status`: `needed` (трябва `grade`),
`already` (вече стигаш). Ако няма публикуван минимум → `422`; тогава пусни потребителя да въведе `target` сам.
Показваме **само оценки**, не точки (точките от ДЗИ ще дойдат след проверка на скалата на МОН — решение Q11).

`second-dzi` — по един ред за всеки предмет и ниво:
```json
{ "total": 413, "rows": [
  { "subject": "MATH", "name": "Математика", "level": "DZI", "eligible": 138, "improves": 44, "in": 41, "close": 25,
    "lostTargets": ["su-kompyutarni-nauki-redovna"] }, "..." ] }
```
`improves` = в колко специалности този ДЗИ **вдига** бала (основната колона за сравнение), `eligible` = колко го
приемат, `lostTargets` = кои от целите на ученика **губи** с този избор (покажи го в червено).

## 7. Основно API (`/api/*`)

### Вход (`/api/auth`)
| | Тяло | Връща |
|---|---|---|
| `POST /api/auth/register` | `{ email, password (≥10), name, role?: "student"\|"teacher", school? }` | `201 { user }` + бисквитка |
| `POST /api/auth/login` | `{ email, password }` | `{ user }` + бисквитка; `401` при грешка |
| `POST /api/auth/logout` | – | `{ ok }` |
| `POST /api/auth/logout-all` | – | изход от всички устройства |
| `GET /api/auth/me` | – | `{ user }` / `401` |
| `PUT /api/auth/password` | `{ current, next }` | `{ ok }` (другите сесии спират) |

`user`: `{ id, email, name, role: "student"|"teacher"|"admin", teacherStatus: "none"|"pending"|"approved"|"rejected", school }`.
Учител с `teacherStatus: "pending"` вижда екран „Чакаш одобрение от администратор“.

### Профил на ученика (`/api/me`)
| | Тяло | Връща |
|---|---|---|
| `GET /api/me/profile` | – | `{ grades, gender, targets[], graduationYear, fit, updatedAt }` |
| `PUT /api/me/profile` | всяко поле по избор: `{ grades?, gender?: "m"\|"f"\|null, targets?: string[] (≤20), graduationYear? }` | профила; `422` при непозната специалност |
| `GET /api/me/overview` | – | `{ profile, targets: { margin, results: [Assessment + id] }, steps: [{ id, title, done }], next, countdown: { belDzi, secondDzi, daysToBelDzi, daysToSecondDzi, dziApplication } }` |
| `GET /api/me/export` | – | JSON с всички данни (бутон „Изтегли моите данни“) |
| `DELETE /api/me` | `{ password }` | изтрива профила завинаги |

`targets` са `id` от услугата за бал (бутон „Добави към целите“ на всяка специалност). `fit` е резултатът от AI
интервюто или от бързия тест (`engine: "claude" | "demo" | "quiz"`), или `null`.

`steps` е пътят на ученика като отметки, винаги в този ред: `direction` (има `fit`) → `grades` (успех и ДЗИ по
БЕЛ) → `targets` (поне една цел) → `secondDzi` (избран втори ДЗИ). `next` е първата неотметната стъпка или
`"prepare"`, когато всичко е готово. Таблото показва една голяма карта „Следваща стъпка“ според `next`:

| `next` | Текст на картата | Бутон → |
|---|---|---|
| `direction` | „Още не знаеш какво да учиш? Отговори на 8 въпроса.“ | Открий посока → `/directions` |
| `grades` | „Въведи успеха си и очакваната оценка на ДЗИ по БЕЛ, за да видиш шансовете си.“ | Въведи оценки → `/profile` |
| `targets` | „Запази специалностите, които те интересуват, и следи шансовете си тук.“ | Към препоръките → `/directions` |
| `secondDzi` | „Виж кой втори ДЗИ ти помага най-много за целите ти.“ | Сравни → `/second-dzi` |
| `prepare` | „Всичко е готово. Остават N дни до ДЗИ по БЕЛ.“ | План за БЕЛ → `/dzi` |

### Класове – ученик
| | Тяло | Връща |
|---|---|---|
| `POST /api/me/classes/join` | `{ code, consent: true }` | `{ class: { id, name } }`; `422` без съгласие |
| `GET /api/me/classes` | – | `[{ id, name, teacher, joinedAt }]` |
| `DELETE /api/me/classes/:id` | – | напуска класа (оттегля съгласието) |

**Текст за съгласието (задължителен чекбокс):** „Съгласен съм учителят ми да вижда обобщена статистика за класа
и моето име, само ако някоя от целите ми е в риск (напр. вторият ми ДЗИ не се приема там). Мога да напусна класа
по всяко време.“

### Учител (`/api/classes`, само одобрени учители)
| | Тяло | Връща |
|---|---|---|
| `GET /api/classes` | – | `[{ id, name, joinCode, createdAt, members }]` |
| `POST /api/classes` | `{ name }` | `201 { id, name, joinCode, … }` |
| `GET /api/classes/:id/dashboard` | – | виж отдолу |
| `POST /api/classes/:id/rotate-code` | – | `{ joinCode }` |
| `DELETE /api/classes/:id/members/:studentId` | – | `{ ok }` |
| `DELETE /api/classes/:id` | – | `{ ok }` |

Табло (реален отговор от демо класа):
```json
{ "class": { "id": "…", "name": "12 А (демо)", "joinCode": "DEMO12" },
  "members": 5, "withGrades": 4, "withTargets": 4, "notStarted": 1,
  "secondDzi": { "MATH": 2, "ENG": 1, "BIO": 1 },
  "targetColumns": { "in": 1, "close": 1, "out": 2, "unknown": 3, "notEligible": 1 },
  "atRisk": [
    { "studentId": "…", "name": "Елена Рискова", "reasons": ["Вторият ДЗИ (ENG) не се приема за „Компютърни науки“"] },
    { "studentId": "…", "name": "Георги Медиков", "reasons": ["Всички цели са „Нереалистично“ при сегашните оценки"] } ] }
```
Покажи кода за влизане едро (за прожектиране в час). Имена на ученици извън `atRisk` **не съществуват** в API-то
нарочно (решение Q16).

### AI интервю (`/api/ai`, всеки влязъл)
| | Тяло | Връща |
|---|---|---|
| `GET /api/ai/status` | – | `{ enabled, engine: "claude"\|"demo", reason, maxTurns }` |
| `POST /api/ai/interviews` | – | `201 { id, engine, reason, reply, turn: 0, maxTurns: 10, done: false }` |
| `POST /api/ai/interviews/:id/messages` | `{ text (1–1000) }` | `{ reply, done: false, turn, maxTurns, engine }` или `{ reply, done: true, turn, engine, result }` |
| `GET /api/ai/interviews/:id` | – | `{ status, engine, turn, transcript[], result }` (за възстановяване след презареждане) |
| `DELETE /api/ai/interviews/:id` | – | прекратява и изтрива разговора |

`result` (същото се записва в `profile.fit`):
```json
{ "directions": [ { "code": "4.6", "name": "Информатика и компютърни науки", "why": "Предложено, защото спомена „програм“…" } ],
  "summary": "…", "engine": "demo", "at": "2026-11-23T16:20:00.000Z" }
```
Екран: чат с прогрес „въпрос 3 от 10“. Когато `done: true` → карти с направленията; всяка карта води към
`GET /api/directions/:code` и към търсене на специалности. Ако `engine === "demo"`, покажи малък етикет
„Демо режим“ (`reason`: `demo_mode` / `no_api_key` / `monthly_cap`). Текст под чата: „Разговорът се изтрива след
края. Пазим само предложените направления.“

### Откриване: интереси → университети (без вход; с вход ползва профила)

Логиката и диаграмите са в [docs/moduli/](moduli/README.md) (модули 01, 02, 04, 05, 06).

| | Тяло | Връща |
|---|---|---|
| `GET /api/discover/questions` | – | `{ questions: [{ id, title, hint?, type: "multi"\|"single", max?, optional, options: [{ id, label }] }] }`: 8 въпроса на бързия тест (`interests, subjects, workStyle, practice, studyYears, cities, needsDorm, workWhileStudying`) |
| `POST /api/discover` | `{ interests: ["tech"] (1–3), subjects?: ["MATH"] (≤3), workStyle?: ["people", "data"] (≤3), cities?: ["sofia"], needsDorm?: "yes"\|"no"\|"unknown", workWhileStudying?: …, grades?, gender? }` | като `POST /api/recommendations`, но `directions[]` имат и `why` („Защото те интересува …“), `warning` (напр. „Учи се поне 6 години, а ти избра до 4.“), `summary` и `programmes` (2–3 специалности: град → има описание → шанс) + `more`; само от 38-те направления със специалности; плюс `saved` (true = записано в профила на влязъл ученик) |
| `POST /api/recommendations` | `{ directions?: ["4.6"], grades?, gender?, preferences? }`; празно тяло за влязъл ученик = от профила (`fit`, оценки, предпочитания) | `{ directions, preferences, gradesUsed, universities: [UniversityMatch], abroad: [], abroadNote, note }`; `422`, ако няма направления |
| `GET /api/universities` | – | `[{ code, name, country, city: { id, name }, website, dorms: { available, priceEur }, workStudyForms, programmes }]` |
| `GET /api/universities/:code` | – | профил: общежития (`dorms`), работа и учене (`workStudy`), `amenities` (такси, общежития, Еразъм+, кариерен център; всяко със `sourceUrl`), `contact` (официален имейл/телефон за прием), `city` (целият град), `directions: [{ code, name, programmes[] }]`, `calendar` (срокове) |
| `GET /api/cities` | – | `[{ id, name, universities[] }]` |
| `GET /api/cities/:id` | – | град: `population`, `costs`, `jobs`, `life[]`, `transport` (всяко число със `sourceUrl`) + `universities[]` |
| `GET /api/programmes/:id/overview` | – | `{ programme, direction, university, city, curriculum \| null, history[], admission, you: null }` |
| `POST /api/programmes/:id/overview` | `{ grades?, gender? }`; празно тяло за влязъл ученик = оценките от профила | същото + `you` (виж по-долу) |
| `GET /bal/v1/programmes?direction=4.6,3.6` | – | специалностите в тези направления; всяка `ProgrammeSummary` има `directionCode` |

`UniversityMatch` = картата на университета + `programmes: [{ id, name, form, directionCode, bal, column, gapToIn, missing }]`,
`columns: { in, close, out, unknown, missingGrades }`, `reasons[]` (зелено), `warnings[]` (жълто), `score`.
Подредени са по `score`.

`preferences` (записва се с `PUT /api/me/profile`):
`{ cities: ["sofia","plovdiv"], needsDorm: true|false|null, workWhileStudying: true|false|null, abroad: true|false|null }`.
`null` = „не знам“; празен `cities` = „без значение“.

`admission` е в общ формат за България и чужбина (модул 05):
`{ country, system: "bg-bal"|"other", summary, requirements: [{ kind, title, detail?, keys? }], formula, steps: [{ title, start, end, url, reference }], tuition, sourceUrl }`.
`steps[].reference: true` = датата е от миналата година, само за ориентир.

`you` = твоят резултат за специалността или `null` (без оценки или без формула):
`{ bal, column, gapToIn, paidIn, thresholds, breakdown: [{ key, name, grade, coef, points }], missing: [{ anyOf, names }], need: [{ key, name, current, grade }] }`.
`need` е празно, освен ако колоната е „На косъм“ или „Нереалистично“: тогава казва каква оценка ти трябва по всеки
изпит, за да стигнеш минимума („поне 5,96 на ДЗИ по БЕЛ“). Така страницата на специалността показва всичко с една
заявка, без отделно извикване на `evaluate` и `invert`.

`history` = минали години: `[{ year, firstRoundMin, paidMin, rounds[], sourceUrl }]`, най-новата първа.
`curriculum` = `{ years, subjectsYear1: [{ name, semester, ects, type }], sourceUrl, notes }` или `null`
(показвай „Учебният план не е публикуван“ + линк към университета).

### Сравнение (без вход)
| | Тяло | Връща |
|---|---|---|
| `POST /api/compare` | `{ kind: "direction"\|"programme", ids: [1–3], grades? }` | `direction`: `{ kind, items: [{ code, name, summary, whatYouStudy, years, careers, employment, programmes, universities, sources }] }`; `programme`: `{ kind, items: [{ id, name, uni, uniName, city, years, formulaText, lastMinimum, chance, amenities, contact, source }], note }` |

Списъкът за сравнение е в `sessionStorage` (`tvoqtfakul:compare`), само в този таб.

### Помощник „Попитай“ (`/api/assistant`, гост или влязъл)
| | Тяло | Връща |
|---|---|---|
| `POST /api/assistant/ask` | `{ question (2–500), context?: { kind: "direction"\|"programme"\|"university"\|"compare"\|"general", id?, ids? }, history? (само гост, ≤6) }` | `{ answered, answer, sources: [{ title, url }], escalate: { uni, uniName, target: "uni"\|"general"\|"none", consultants, online, needsLogin, contact } \| null, engine: "claude"\|"demo", remaining (гост) \| null, expiresInHours: 6 }`; `429 { code: "register_required" }` след 20 въпроса на ден за гост |
| `GET /api/assistant/chat` | – | `{ messages, expiresAt }` (влязъл); `{ messages: [], guest: true, limit }` (гост) |
| `DELETE /api/assistant/chat` | – | `{ ok: true }` |

Отговаря само по откъси от нашите данни. Без откъс: `answered: false` и `escalate` (консултант от университета →
общ консултант → официален контакт). Гост: разговорът е в `localStorage` (`tvoqtfakul:assistant`, 6 ч.).

### Кариерни консултанти
| | Кой | Тяло | Връща |
|---|---|---|---|
| `GET /api/consultants/route?uni=SU` | всеки | – | `{ enabled, target, consultants, online, contact }` |
| `GET /api/consultants` | всеки | – | одобрените: `[{ id, name, title, uni, uniName, hours, hoursText, online }]` |
| `POST /api/questions` | ученик | `{ uni?, text (10–2000), context?, shareDirections? }` | въпросът; `429` при 3 отворени; `409 + contact`, ако няма консултант |
| `GET /api/questions/mine` | ученик | – | `{ unread, questions: [{ id, uni, uniName, text, status, answer, answeredBy, answeredAt, seenAt, createdAt }] }` |
| `POST /api/questions/mine/seen` | ученик | – | `{ ok }` |
| `GET /api/consultant/questions?status=open` | одобрен консултант | – | въпросите за неговия университет (общият: без университет + университети без консултант); от ученика само `askerFirstName` |
| `POST /api/consultant/questions/:id/answer` | одобрен консултант | `{ answer }` | въпросът |
| `POST /api/consultant/questions/:id/close` \| `/report` | одобрен консултант | – | въпросът |
| `GET` / `PUT /api/consultant/me` | консултант | `{ hours?: [{ day (1–7), from, to }], title? }` | профилът; часовете са в Europe/Sofia |

Регистрация на консултант: `POST /api/auth/register` с `role: "consultant"`, `consultantUni` (код или `null` за общ),
`consultantTitle`, `consultantProofUrl` (https), `consultantHours`. Имейлът трябва да е от домейна на университета.
Статусът е `pending` до одобрение.

### Насоки, ДЗИ, календар (без вход)
| | Връща |
|---|---|
| `GET /api/flags` | `{ registration, teacher_registration, consultants, assistant, ai_interview, demo_mode, teacher_dashboard }` (bool) |
| `GET /api/directions` | `{ source, directions: [{ code, name, areaCode, areaName, curricula, hasProgrammes, summary, schoolSubjects, note }] }` (52; 38 с `hasProgrammes`) |
| `GET /api/directions/:code` | направление + `profile` („Какво представлява“: `summary, years, whatYouStudy, careers, employment, goodFit, mayNotLike, fitLabel, sources, gaps, checkedAt`) + `note` + `whereToStudy: [{ uni, uniName, city, programmes, amenities, contact }]` + `abroad: { available: false, note }` + `curricula[]` + `rsvu[]` |
| `GET /api/dzi` | дати 2027, формат на изпитите, скала, минали изпити |
| `GET /api/bel/plan?hoursPerWeek=4` | `{ exam, weeksLeft, hoursPerWeek, taskTypes, sources, pastPapers, weeks: [{ week, start, focus[], tasks[], hours, kind: "learn"\|"mock"\|"final" }], note }` |
| `GET /api/calendar?unis=SU,PU` | `{ dzi[], universities2027[], universities2026Reference[], note }` |
| `GET /api/calendar.ics?unis=SU,PU` | iCal файл — бутон „Добави в календара“ (линк, не fetch) |

### Администратор (`/api/admin`, роля admin)
| | Тяло | Връща |
|---|---|---|
| `GET /api/admin/stats` | – | `{ users: { student, teacher, admin }, classes, finishedInterviews, pendingTeachers }` |
| `GET /api/admin/consultants?status=pending` | – | консултантите с университет, длъжност, линк за доказателство и работно време |
| `POST /api/admin/consultants/:id/decision` | `{ approve: bool }` | `{ id, teacherStatus }` |
| `POST /api/admin/users/:id/block` | `{ blocked: bool }` | блокира/отблокира и обезсилва сесиите (админ не може да бъде блокиран) |
| `GET /api/admin/questions/reported` | – | въпросите със сигнал |
| `GET /api/admin/teachers?status=pending` / `POST …/:id/decision` | – | учители (екранът е скрит, флаг `teacher_dashboard`) |
| `POST /api/admin/formulas/validate` | `{ expr, maxBal? }` | `{ ok, computedMax, variables[] }` или `{ ok: false, error, position }` |
| `PUT /api/admin/programmes/:id` | `{ expr, maxBal, sourceUrl, year?, sourceNote?, notes? }` | новия детайл; `422` ако не минава проверката |
| `POST /api/admin/minimums/import` | `{ csv }` (колони `programme_id,year,round,group,min_bal,source_url`) | `{ imported }` или `422 { errors[{row, error}] }` |
| `GET /api/admin/audit?limit=50&beforeId=&entity=` | – | `[{ id, action, entity, entityId, before, after, ip, at, actor }]` |
| `GET /api/admin/flags` / `PUT /api/admin/flags/:key` | `{ enabled }` | флаговете |
| `GET /api/admin/ai-usage` | – | `{ month, model, calls, inputTokens, outputTokens, costEur, capEur, daily[] }` |

Редактор на формули: поле за `expr`, под него на живо (debounce ~300 ms) `POST /api/admin/formulas/validate`;
при `ok: false` подчертай знака на `position`. Покажи `computedMax` до `maxBal` („при всички 6.00 = 24 ✓“).
Граматика: `DZI(BEL)`, `DZI2(MATH)`, `DIP(MATH)`, `EXAM(KSI_MATH)`, `DIP_AVG`, `max(a, b, …)`, `coalesce(a, b, …)`,
`+`, `*`, числа. Пример: `3*DZI(BEL) + DIP_AVG`, `2*max(DZI(MATH), DZI(INF)) + DIP(MATH) + DIP_AVG`.

## 8. Флагове в интерфейса

Прочети `GET /api/flags` при старт и скрий/изключи: регистрация (`registration`), опцията „Учител“ при
регистрация (`teacher_registration`, по подразбиране изкл.), консултантите (`consultants`), „Попитай“ (`assistant`),
AI интервюто (`ai_interview`), учителските екрани (`teacher_dashboard`, по подразбиране изкл.).
`demo_mode: true` → малък банер „Демо режим“.

## 9. Списък на екраните

**Без вход:** начало (три входа) · „Открий посока“ (тест от 8 въпроса → направления с 2–3 специалности) · каталог
на направленията (`/directions?catalogue=1`) · „Какво представлява“ (`/directions/:code`) · сравнение (`/compare`) ·
„Попитай“ на страниците на направление, специалност, университет и сравнение · университет · град · специалност ·
„Кандидатстване“: калкулатор (`?direction=` филтър), втори ДЗИ, ДЗИ и план за БЕЛ, календар · „Как работи
прогнозата“ · вход / регистрация · поверителност.

**Кандидат-студент:** табло · профил с оценки · AI интервю · цели · „Моите въпроси“ (`/questions`) · настройки.

**Консултант:** кутия с въпроси и работно време (`/consultant`); чакащ одобрение.

**Администратор:** статистика · консултанти (одобрение, блокиране) · формули · минимуми · флагове · одит · разход за AI.

Изисквания от регламента, които зависят от интерфейса: работи на телефон, достъпност (контраст, етикети на полетата,
навигация с клавиатура), български език.

## 10. Тестови акаунти

Паролата е `SEED_PASSWORD` от `.env` (локално по подразбиране в `docs/DEPLOY.md`).

| Имейл | Роля |
|---|---|
| `admin@tvoqtfakul.test` | администратор |
| `konsultant-su@tvoqtfakul.test` | консултант на СУ (одобрен, пон–пет 10–17, демо профил) |
| `konsultant@tvoqtfakul.test` | общ консултант (одобрен, всеки ден 08–22, демо профил) |
| `konsultant-chaka@tvoqtfakul.test` | консултант на ПУ, чака одобрение |
| `uchitel@tvoqtfakul.test` | учител (одобрен; екранът е скрит по подразбиране), има клас „12 А (демо)“ с код `DEMO12` |
| `chakasht@tvoqtfakul.test` | учител, чака одобрение |
| `uchenik@tvoqtfakul.test` | ученик с оценки и 3 цели |
| `uchenik2@tvoqtfakul.test` … `uchenik5@tvoqtfakul.test` | ученици в демо класа (единият е в риск заради втория ДЗИ) |
