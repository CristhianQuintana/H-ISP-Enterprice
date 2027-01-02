FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN groupadd --system --gid 10001 hisp \
  && useradd --system --uid 10001 --gid hisp --home-dir /app --shell /usr/sbin/nologin hisp \
  && mkdir -p /app/storage \
  && chown -R hisp:hisp /app
COPY --from=build --chown=hisp:hisp /app/node_modules ./node_modules
COPY --chown=hisp:hisp package.json ./
COPY --chown=hisp:hisp src ./src
USER hisp
EXPOSE 3010
HEALTHCHECK --interval=15s --timeout=5s --retries=10 --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:3010/internal/v1/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/main.js"]
