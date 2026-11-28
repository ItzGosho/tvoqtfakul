# Сглобява интерфейса (apps/web) и го сервира с Caddy. Докато apps/web го няма, сервира заместител.
FROM node:26-slim AS web
WORKDIR /app
COPY . .
RUN if [ -f apps/web/package.json ]; then \
      npm ci --no-audit --no-fund && npm run build -w apps/web && cp -r apps/web/dist /site; \
    else cp -r infra/caddy/placeholder /site; fi

FROM caddy:2-alpine
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web /site /srv/site
