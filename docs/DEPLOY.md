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

Автоматично пускане: в GitHub → Settings → Secrets добави `VPS_HOST`, `VPS_USER` (deploy), `VPS_SSH_KEY`,
`VPS_KNOWN_HOSTS` (`ssh-keyscan -H <host>`), а в Variables — `DOMAIN`. После всеки таг `git tag v0.2.0 && git push --tags`
пуска нова версия и проверява `/api/health`.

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
| **Връщане към предишна версия** | `cd /opt/tvoqtfakul && git fetch --tags && git checkout v0.ПРЕДИШНА && docker compose up -d --build && SEED_PASSWORD=… infra/smoke.sh https://tvoqtfakul.tech` |
| Връщане, ако новата версия е сменила базата | първо `infra/backup.sh`, после горното, после „Възстановяване от архив“ с архива отпреди новата версия |
| Нова миграция след промяна на схемата | `cd services/api && npm run db:generate` (прилага се сама при старт) |

## Правила за пускане

- Пускай нова версия **само след** зелени `npm run typecheck`, `npm test` и `npm run check:browser -w apps/web`.
- Преди всеки таг запиши текущата версия (`git describe --tags`), за да знаеш към коя да се върнеш.
- **Не пускай нищо по време на защитата (4–6.12.2026).** Последният таг е поне ден преди нея.
- Миграциите на базата вървят само напред. Ако новата версия добавя миграция, направи `infra/backup.sh` преди тага.
