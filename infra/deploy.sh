#!/usr/bin/env bash
# Пуска версия <sha> на сървъра и я проверява със smoke теста. Ако нещо се счупи, връща предишната версия
# (и базата, ако новата версия е добавила миграция). Вика се от GitHub Actions (.github/workflows/deploy.yml)
# или на ръка:  /opt/tvoqtfakul/infra/deploy.sh <sha>   (FORCE=1 за пускане по време на защитата)
set -euo pipefail
NEW=${1:?дай sha на версията}
cd /opt/tvoqtfakul
exec 9>/tmp/tvoqtfakul-deploy.lock
flock -n 9 || { echo "Друго пускане върви в момента."; exit 1; }

log() { echo "$(date -Is) $*" | tee -a /var/backups/tvoqtfakul/deploy.log; }
env_get() { grep "^$1=" .env | cut -d= -f2-; }
DOMAIN=$(env_get DOMAIN)

day=$(TZ=Europe/Sofia date +%F)
if [[ "$day" > "2026-12-03" && "$day" < "2026-12-07" && -z "${FORCE:-}" ]]; then
  log "ПРОПУСНАТО $NEW: защитата е 4–6.12, без пускане (FORCE=1 за изключение)"
  exit 0
fi

git fetch -q origin
NEW=$(git rev-parse --verify "$NEW^{commit}")
PREV=$(git rev-parse HEAD)
[ "$NEW" = "$PREV" ] && { log "Вече е пусната $NEW"; exit 0; }

check() {
  docker compose up -d --build --wait --remove-orphans &&
    SEED_PASSWORD=$(env_get SEED_PASSWORD) infra/smoke.sh "https://$DOMAIN"
}

log "Пускане $PREV → $NEW"
infra/backup.sh
dump=$(ls -t /var/backups/tvoqtfakul/db-*.dump | head -1)
cp "$dump" /var/backups/tvoqtfakul/pre-deploy.dump
migrations_changed=$(git diff --name-only "$PREV" "$NEW" -- services/api/drizzle | head -1)

git checkout -q --force --detach "$NEW"
if check; then
  docker image prune -f >/dev/null
  log "ГОТОВО $NEW"
  exit 0
fi

log "СЧУПЕНО $NEW → връщам $PREV"
git checkout -q --force --detach "$PREV"
if [ -n "$migrations_changed" ]; then
  docker compose stop api
  docker compose up -d --wait db
  docker compose exec -T db pg_restore -U tvoqtfakul -d tvoqtfakul --clean --if-exists \
    </var/backups/tvoqtfakul/pre-deploy.dump
  log "Базата е върната от архива отпреди пускането"
fi
if check; then
  log "ВЪРНАТО $PREV (работи)"
else
  log "ВНИМАНИЕ: и $PREV не минава проверката, виж: docker compose logs"
fi
exit 1
