#!/usr/bin/env bash
# Системен тест на работещата система през Caddy. Спира с код 1 при първата грешка.
#   SEED_PASSWORD=… infra/smoke.sh https://tvoqtfakul.tech
set -euo pipefail
B=${1:-https://localhost}
PW=${SEED_PASSWORD:?задай SEED_PASSWORD}
J=$(mktemp)
trap 'rm -f "$J"' EXIT
c() { curl -k -s --fail-with-body "$@"; }
H=(-H 'x-requested-with: tvoqtfakul' -H "origin: $B" -H 'content-type: application/json')
ok() { echo "✓ $1"; }
need() { python3 -c "import json,sys; d=json.load(sys.stdin); assert $1, d" || { echo "✗ $2"; exit 1; }; }

c "$B/api/health" | need "d['ok']" 'health'
ok health
c -o /dev/null -D - "$B/" | grep -qi "content-security-policy: default-src 'self'" && ok 'CSP на началната страница'
c -D - -o /dev/null "$B/robots.txt" | grep -qi '^content-type: text/plain' || { echo '✗ robots.txt не е text/plain'; exit 1; }
c "$B/robots.txt" | grep -q '^User-agent:' && ok 'robots.txt'
c "$B/sitemap.xml" | python3 -c "import sys,re; x=sys.stdin.read(); assert x.startswith('<?xml') and len(re.findall('<loc>', x)) >= 1200, len(x)" || { echo '✗ sitemap.xml'; exit 1; }
ok 'sitemap.xml'
JSF=$(c "$B/" | grep -oE '/assets/[^"]+\.js' | head -1)
c -D - -o /dev/null "$B$JSF" | grep -qi 'cache-control: public, max-age=31536000, immutable' || { echo '✗ кеш за /assets/'; exit 1; }
ok 'кеш за /assets/ (1 година)'
c "$B/bal/v1/universities" | need "len(d) >= 25" 'bal: поне 25 университета'
ok 'bal: поне 25 университета'
c "$B/api/discover/questions" | need "len(d['questions']) == 8" 'тест: 8 въпроса'
ok 'тест: 8 въпроса'
c "$B/api/directions" | need "sum(1 for x in d['directions'] if x['hasProgrammes']) >= 49" 'поне 49 направления със специалности'
ok 'поне 49 направления със специалности'
c "$B/api/directions/4.6" | need "d['profile'] and d['whereToStudy']" 'профил и „Къде се учи“'
ok 'профил и „Къде се учи“ за 4.6'
c "${H[@]}" -d '{"kind":"direction","ids":["4.6","3.6"]}' "$B/api/compare" | need "len(d['items']) == 2" 'сравнение'
ok 'сравнение'
c "${H[@]}" -d '{"question":"Има ли общежития в Пловдив?","context":{"kind":"direction","id":"4.6"}}' \
  "$B/api/assistant/ask" | need "d['answered'] and d['sources']" 'помощник с източник'
ok 'помощник отговаря с източник'
c "${H[@]}" -d '{"question":"Кой ще спечели световното по футбол?"}' "$B/api/assistant/ask" |
  need "not d['answered'] and d['escalate']" 'помощник: няма информация → ескалация'
ok 'помощник: няма информация → ескалация'
c -c "$J" "${H[@]}" --data-raw "$(printf '{"email":"konsultant@tvoqtfakul.test","password":"%s"}' "$PW")" \
  "$B/api/auth/login" | need "d['user']['role'] == 'consultant'" 'вход на консултант'
ok 'вход на консултант'
c -b "$J" "$B/api/consultant/questions" >/dev/null && ok 'кутия на консултанта'
code=$(curl -k -s -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{}' "$B/api/auth/login")
[ "$code" = 403 ] && ok "CSRF без заглавка → $code" || { echo "✗ CSRF без заглавка → $code"; exit 1; }
c "$B/api/calendar.ics" | head -1 | grep -q BEGIN:VCALENDAR && ok 'iCal'
c -o /dev/null "$B/api/docs/" && ok 'OpenAPI документация'
echo 'Всичко е наред.'
