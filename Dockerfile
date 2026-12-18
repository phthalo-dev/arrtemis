# syntax=docker/dockerfile:1

# ---- build ----
FROM node:26-alpine AS build
# Keep in sync with "packageManager" in package.json (Node 26 no longer bundles corepack).
RUN npm install -g pnpm@12.18.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/arr-client/package.json packages/arr-client/
COPY packages/qbit-client/package.json packages/qbit-client/
COPY packages/theme/package.json packages/theme/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# Prod-only server: its own node_modules plus package.json (dist is copied below).
RUN pnpm --filter @arrtemis/server deploy --prod /out/server \
 && rm -rf /out/server/dist /out/server/src /out/server/tsconfig*.json /out/server/pnpm-*.yaml \
 && cp -r apps/server/dist /out/server/dist \
 && find /out/server/dist -name '*.map' -delete \
 && cp -r apps/web/dist /out/web \
 && find /out/web -name '*.map' -delete

# ---- runtime ----
FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST=/app/web
WORKDIR /app/server
COPY --from=build --chown=node:node /out/server /app/server
COPY --from=build --chown=node:node /out/web /app/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD sh -c 'bp="${BASE_PATH:-}"; bp="${bp#/}"; bp="${bp%/}"; wget -qO- "http://127.0.0.1:${PORT}${bp:+/$bp}/healthz" >/dev/null || exit 1'
ENTRYPOINT ["node", "dist/main.js"]
