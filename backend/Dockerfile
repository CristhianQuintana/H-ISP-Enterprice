FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json prisma.config.ts ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 10001 hisp \
  && useradd --system --uid 10001 --gid hisp --home-dir /app --shell /usr/sbin/nologin hisp
COPY --from=build --chown=hisp:hisp /app/node_modules ./node_modules
COPY --from=build --chown=hisp:hisp /app/dist ./dist
COPY --from=build --chown=hisp:hisp /app/prisma ./prisma
COPY --from=build --chown=hisp:hisp /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=hisp:hisp /app/package.json ./package.json
USER hisp
EXPOSE 3000
CMD ["node", "dist/main.js"]
