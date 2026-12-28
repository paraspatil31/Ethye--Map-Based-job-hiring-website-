# ==============================================================================
# JobNearby Server Production Dockerfile (OPS-002)
# Multi-stage, minimal, non-root Node 24 Alpine container
#
# Build from workspace root:
#   docker build -t ethye-server:latest -f apps/server/Dockerfile .
#
# Run container:
#   docker run -p 8080:8080 --env-file apps/server/.env ethye-server:latest
# ==============================================================================

# --- Stage 1: Build & Bundle ---
FROM node:24-alpine AS builder

WORKDIR /app

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@10.29.3 --activate

# Copy monorepo dependency manifests and shared TypeScript configs
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tsconfig.base.json tsconfig.json ./
COPY scripts/check-pnpm.cjs ./scripts/check-pnpm.cjs
COPY packages/ ./packages/
COPY apps/server/ ./apps/server/

# Install dependencies for server workspace
RUN pnpm install --frozen-lockfile

# Typecheck and build bundled server output
RUN pnpm --filter @workspace/server run typecheck
RUN pnpm --filter @workspace/server run build

# Prune dev dependencies for lean production deployment
RUN pnpm --filter @workspace/server --prod deploy /app/deploy

# --- Stage 2: Production Runtime ---
FROM node:24-alpine AS runner

WORKDIR /app

# Security: Create unprivileged user & group
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs

# Security & runtime environment
ENV NODE_ENV=production
ENV APP_ENV=production
ENV PORT=8080

# Copy built bundle and production dependencies
COPY --from=builder --chown=nodejs:nodejs /app/apps/server/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/deploy/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/apps/server/package.json ./package.json

USER nodejs

EXPOSE 8080

# Healthcheck against liveness endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e 'fetch("http://localhost:" + (process.env.PORT || 8080) + "/api/healthz").then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))'

# Start server with source-map support
CMD ["node", "--enable-source-maps", "./dist/index.mjs"]
