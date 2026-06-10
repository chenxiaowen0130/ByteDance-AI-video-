# ── Builder stage ─────────────────────────────────────────────
FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /app

# Copy workspace config
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY turbo.json ./

# Copy all package manifests (needed for dependency resolution)
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/types/package.json packages/types/
COPY packages/agent-core/package.json packages/agent-core/
COPY packages/editor-core/package.json packages/editor-core/
COPY packages/video-engine/package.json packages/video-engine/
COPY packages/volcengine/package.json packages/volcengine/
COPY packages/queue/package.json packages/queue/

# Install all dependencies
RUN pnpm install --frozen-lockfile

# Copy source
COPY . .

# Build all packages (server + web + worker)
RUN pnpm turbo build --filter=server --filter=web --filter=worker

# ── Production stage ──────────────────────────────────────────
FROM node:20-alpine AS runner

RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/package.json ./apps/server/package.json
COPY --from=builder /app/node_modules/.pnpm ./node_modules/.pnpm
COPY --from=builder /app/packages ./packages

ENV NODE_ENV=production
ENV PORT=3001

USER nodejs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health/live 2>/dev/null || wget -qO- http://localhost:3001/api/health || exit 1

CMD ["node", "apps/server/dist/index.js"]

# ── Web runner stage ─────────────────────────────────────────
FROM node:20-alpine AS web-runner

RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

WORKDIR /app

# Next.js standalone output mirrors monorepo layout
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/public ./apps/web/public

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

USER nodejs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/ 2>/dev/null | head -c 1 > /dev/null || exit 1

CMD ["node", "apps/web/server.js"]

# ── Worker stage ─────────────────────────────────────────────
FROM node:20-alpine AS worker-runner

RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

WORKDIR /app

COPY --from=builder /app/apps/worker/dist ./apps/worker/dist
COPY --from=builder /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=builder /app/node_modules/.pnpm ./node_modules/.pnpm
COPY --from=builder /app/packages ./packages

ENV NODE_ENV=production

USER nodejs

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "process.exit(0)" || exit 1

CMD ["node", "apps/worker/dist/index.js"]
