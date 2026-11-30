# Stages 1 and 2 run on the build machine's own platform: their output
# (dist) is plain JS, and Bun crashes under QEMU emulation (SIGABRT) when an
# Apple Silicon Mac builds the amd64 image
# Stage 1: Dependencies
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a AS deps
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Stage 2: Builder
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NODE_ENV=production
RUN bun run build

# Stage 3: Production
FROM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a AS production
WORKDIR /app

# Security fixes newer than the base image: every build takes the current
# Alpine updates (e.g. openssl), so a new release picks up what the weekly
# image scan (.github/workflows/audit.yml) reports
RUN apk upgrade --no-cache

ENV NODE_ENV=production

# Install only production dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Copy built assets
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public

# Copy necessary config files
COPY drizzle.config.ts ./
COPY tsconfig.json ./
COPY vite.config.ts ./
COPY server.ts ./
# server.ts adds the security headers to static files
COPY src/lib/securityHeaders.ts ./src/lib/securityHeaders.ts
COPY run.sh ./
RUN chmod +x run.sh

# Copy drizzle migrations if they exist
COPY src/drizzle ./src/drizzle

# Schema migrations and one-off data tasks, run by run.sh at startup
COPY src/db.ts ./src/db.ts
COPY src/lib/maintenance.ts ./src/lib/maintenance.ts
COPY scripts/migrate.ts ./scripts/migrate.ts
COPY scripts/maintenance.ts ./scripts/maintenance.ts

EXPOSE 80

CMD ["run.sh"]