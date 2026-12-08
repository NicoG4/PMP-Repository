# Image unique : API + temps réel + application web (servie en statique par le serveur).
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY packages packages
COPY apps apps
RUN pnpm --filter @nova/web build \
 && pnpm --filter @nova/server --filter @nova/shared typecheck

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 WEB_DIR=/app/apps/web/dist MEDIA_DIR=/data/media
COPY --from=build /app /app
COPY scenarios /app/scenarios
RUN mkdir -p /data/media && chown -R node:node /data
USER node
WORKDIR /app/apps/server
EXPOSE 3000
VOLUME ["/data"]
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--import", "tsx", "src/main.ts"]
