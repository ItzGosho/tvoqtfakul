# Курс

Уеб система, която помага на ученици от 11–12 клас да изберат специалност и да разберат с какви оценки имат шанс
за нея: 420 специалности в 8 университета (за 413 балът се смята автоматично), три колони („Влизаш“, „На косъм“, „Нереалистично“),
„какво ми трябва“, избор на втори ДЗИ, AI интервю за насока, табло за учители.

Проект за НОИТ 2027 и турнира „Джон Атанасов“ 2026, направление „Разпределени приложения“. Лиценз: GPL-3.0.

## Архитектура

```mermaid
flowchart LR
  B[Браузър] -->|HTTPS| C[Caddy<br/>TLS, заглавки за сигурност]
  C -->|/| W[web<br/>React SPA]
  C -->|/api| A[api<br/>акаунти, роли, класове,<br/>админ, AI, календар]
  C -->|/bal| L[bal<br/>формули, бал, колони,<br/>обратно изчисляване]
  A -->|REST| L
  A --> D[(PostgreSQL)]
  A -->|HTTPS| X[Anthropic API<br/>с месечен таван]
  L --> F[(data/<br/>формули, минимуми)]
```

| Папка | Какво е |
|---|---|
| `services/bal` | микроуслуга за бал: собствен език за формули, каталог, класификация, проверка на точността ([README](services/bal/README.md)) |
| `services/api` | основно REST API: вход (argon2id, httpOnly JWT), роли, профил, класове, админ панел, одит, флагове, AI интервю, iCal, план за БЕЛ |
| `apps/web` | интерфейс (Vite + React); договорът е в [docs/API.md](docs/API.md) |
| `data/` | събрани и проверени данни с източник за всеки запис ([DATA_STATUS.md](DATA_STATUS.md)) |
| `infra/` | Caddy, резервни копия, системен тест |
| `docs/` | [API](docs/API.md) · [ръководство](docs/RAKOVODSTVO.md) · [сигурност](docs/SECURITY.md) · [деплой](docs/DEPLOY.md) · [турнир](docs/turnir/) |

## Бърз старт

```bash
cp .env.example .env          # попълни тайните
docker compose up -d --build  # https://localhost
docker compose exec api node services/api/dist/seed.js
```

Разработка и тестове:

```bash
npm install
npm test          # 151 теста; PostgreSQL в паметта (PGlite), не иска Docker
npm run typecheck
```

Документация на API-тата (OpenAPI): `/api/docs` и `/bal/docs`.

## Тестови акаунти

`admin@kurs.test` (администратор), `uchitel@kurs.test` (учител, клас с код `DEMO12`), `chakasht@kurs.test` (учител,
чака одобрение), `uchenik@kurs.test` … `uchenik5@kurs.test` (ученици). Паролата е `SEED_PASSWORD` от `.env`.

## Работен процес

Клон → pull request → CI (типове, тестове, build, Docker образи, системен тест с docker compose) → merge.
Таг `v*` пуска нова версия на сървъра ([deploy.yml](.github/workflows/deploy.yml)).

## История на кода

Git хранилището е създадено на 26.11.2026. Дотогава проектът е разработван без контрол на версиите, затова първите
commit-и са възстановени по реалните дати на създаване на файловете (22–26.11.2026). В тях е съдържанието на
файловете към 26.11, а не междинните им версии. Всичко след това е нормална история.
