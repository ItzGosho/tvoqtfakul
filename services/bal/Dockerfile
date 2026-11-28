# Контекст: коренът на хранилището (docker compose го задава).
FROM node:26-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm run build -w @tvoqtfakul/bal

FROM node:26-slim AS deps
WORKDIR /app
COPY . .
RUN npm ci --omit=dev --no-audit --no-fund -w @tvoqtfakul/bal

FROM node:26-slim
ENV NODE_ENV=production TVOQTFAKUL_DATA_DIR=/app/data PORT=4001 BAL_OVERRIDES_FILE=/var/lib/bal/overrides.json
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/services/bal/dist ./services/bal/dist
COPY --from=build /app/services/bal/package.json ./services/bal/
COPY data ./data
RUN mkdir -p /var/lib/bal && chown node:node /var/lib/bal
USER node
EXPOSE 4001
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD node -e "fetch('http://127.0.0.1:4001/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "services/bal/dist/server.js"]
