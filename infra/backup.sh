#!/usr/bin/env bash
# Нощно архивиране на базата и промените по формулите. На VPS:
#   crontab -e  →  15 3 * * * /opt/kurs/infra/backup.sh >> /var/log/kurs-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
dir=/var/backups/kurs
mkdir -p "$dir"
stamp=$(date +%F)
docker compose exec -T db pg_dump -U kurs -d kurs --format=custom > "$dir/db-$stamp.dump"
docker compose cp bal:/var/lib/bal/overrides.json "$dir/overrides-$stamp.json" 2>/dev/null || true
find "$dir" -type f -mtime +14 -delete
echo "$(date -Is) backup ok"
