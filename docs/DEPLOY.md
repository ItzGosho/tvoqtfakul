# Пускане в продукция (VPS)

Изисквания: Ubuntu 24.04, 1 vCPU, 1–2 GB RAM, домейн с A запис към IP-то на сървъра.

```bash
# 1. На сървъра (като root): Docker, защитна стена, потребител
apt update && apt install -y docker.io docker-compose-v2 git ufw
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
adduser --disabled-password deploy && usermod -aG docker deploy
mkdir -p /opt/tvoqtfakul && chown deploy /opt/tvoqtfakul

# 2. Като deploy
git clone https://github.com/ItzGosho/tvoqtfakul.git /opt/tvoqtfakul && cd /opt/tvoqtfakul
cp .env.example .env && nano .env           # тайни: openssl rand -base64 48
docker compose up -d --build
docker compose exec api node services/api/dist/seed.js   # тестови акаунти (SEED_PASSWORD от .env)
SEED_PASSWORD=… infra/smoke.sh https://tvoqtfakul.tech   # проверка

# 3. Нощни резервни копия
crontab -e   # 15 3 * * * /opt/tvoqtfakul/infra/backup.sh >> /var/log/tvoqtfakul-backup.log 2>&1
```

## Автоматично пускане

Всеки merge в `main` с зелен CI се пуска сам (`.github/workflows/deploy.yml`):

1. GitHub Actions качва кода на сървъра (репото е частно, затова сървърът не тегли от GitHub).
2. `infra/deploy.sh <sha>` прави архив на базата, сглобява и пуска новата версия, после пуска `infra/smoke.sh`.
3. Ако сглобяването, здравните проверки или smoke тестът паднат, връща предишната версия (и базата от архива,
   ако новата е добавила миграция). Workflow-ът става червен и GitHub праща имейл.
4. 4–6.12.2026 (защитата) не пуска нищо, освен с `FORCE=1`.

Дневник: `/var/backups/tvoqtfakul/deploy.log`. Ръчно: `infra/deploy.sh <sha>` на сървъра или Actions → Deploy →
Run workflow.

Настройка (веднъж): отделен ключ само за деплой, ограничен с `infra/ssh-gate.sh`:

```bash
ssh-keygen -t ed25519 -N '' -C github-deploy -f deploy_key
# на сървъра, в /home/deploy/.ssh/authorized_keys:
#   command="/opt/tvoqtfakul/infra/ssh-gate.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding <deploy_key.pub>
gh secret set VPS_HOST -b 68.210.151.195
gh secret set VPS_USER -b deploy
gh secret set VPS_SSH_KEY < deploy_key
ssh-keyscan -H 68.210.151.195 | gh secret set VPS_KNOWN_HOSTS
```

## Локално

```bash
cp .env.example .env    # DOMAIN=localhost и произволни тайни
docker compose up -d --build
# https://localhost (самоподписан сертификат от Caddy)
```

Без Docker, за разработка:

```bash
npm install
# PostgreSQL: docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=dev postgres:17-alpine
cd services/bal && BAL_INTERNAL_TOKEN=dev-token npm run dev     # :4001
cd services/api && DATABASE_URL=postgres://postgres:dev@localhost:5432/postgres \
  JWT_SECRET=dev-secret-dev-secret-dev-secret-123 BAL_INTERNAL_TOKEN=dev-token COOKIE_SECURE=false \
  npm run dev                                                    # :4000, миграциите се пускат сами
cd services/api && DATABASE_URL=… SEED_PASSWORD=Tvoqtfakul-Demo-2026 npx tsx src/seed.ts
```

Тестове: `npm test` (не иска база — ползва PGlite в паметта).

## Обслужване

| Задача | Команда |
|---|---|
| Логове | `docker compose logs -f api` |
| Демо режим без интернет | Админ панел → Флагове → `demo_mode` |
| Възстановяване от архив | `docker compose exec -T db pg_restore -U tvoqtfakul -d tvoqtfakul --clean < /var/backups/tvoqtfakul/db-ДАТА.dump` |
| **Връщане към предишна версия** | `/opt/tvoqtfakul/infra/deploy.sh <sha на предишната>` (виж `deploy.log`) или Actions → Deploy → Run workflow с този sha |
| Връщане, ако новата версия е сменила базата | първо `infra/backup.sh`, после горното, после „Възстановяване от архив“ с архива отпреди новата версия |
| Нова миграция след промяна на схемата | `cd services/api && npm run db:generate` (прилага се сама при старт) |

## Правила за пускане

- Пускай нова версия **само след** зелени `npm run typecheck`, `npm test` и `npm run check:browser -w apps/web`.
- **Не пускай нищо по време на защитата (4–6.12.2026).** `deploy.sh` сам пропуска тези дни.
- Миграциите на базата вървят само напред. `deploy.sh` прави архив преди всяко пускане и го връща при провал.
