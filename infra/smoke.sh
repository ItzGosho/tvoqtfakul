#!/usr/bin/env bash
# Системен тест на работещата система през Caddy (HTTPS).
#   SEED_PASSWORD=… infra/smoke.sh https://kurs-bg.com
set -u
B=${1:-https://localhost}
J=$(mktemp)
c() { curl -k -s "$@"; }
echo "health: $(c $B/api/health)"
c -o /dev/null -w "root %{http_code}; csp=%header{content-security-policy}\n" $B/ | cut -c1-80
echo "bal: $(c $B/bal/v1/universities | head -c 120)"
BODY=$(printf '{"email":"uchitel@kurs.test","password":"%s"}' "${SEED_PASSWORD:?задай SEED_PASSWORD}")
echo "login: $(c -c $J -H 'x-requested-with: kurs' -H "origin: $B" -H 'content-type: application/json' --data-raw "$BODY" $B/api/auth/login)"
ID=$(c -b $J $B/api/classes | python3 -c "import json,sys;print(json.load(sys.stdin)[0]['id'])")
c -b $J $B/api/classes/$ID/dashboard | python3 -m json.tool
c -o /dev/null -w "docs %{http_code}\n" $B/api/docs/
c -I $B/api/health | grep -iE "strict|x-content|^server"
echo "csrf без заглавка: $(c -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{}' $B/api/auth/login)"
echo "ics: $(c $B/api/calendar.ics | head -3 | tr -d '\r' | tr '\n' ' ')"
rm -f $J
