# Контекст: коренът на хранилището (docker compose го задава).
FROM node:22-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm run build -w @tvoqtfakul/api

FROM node:22-slim AS deps
WORKDIR /app
COPY . .
RUN npm ci --omit=dev --no-audit --no-fund -w @tvoqtfakul/api

FROM node:22-slim
ENV NODE_ENV=production TVOQTFAKUL_DATA_DIR=/app/data PORT=4000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/services/api/dist ./services/api/dist
COPY --from=build /app/services/api/drizzle ./services/api/drizzle
COPY --from=build /app/services/api/package.json ./services/api/
COPY data ./data
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# Миграциите се прилагат при старт (server.ts).
CMD ["node", "services/api/dist/server.js"]
