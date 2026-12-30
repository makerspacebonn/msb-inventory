# Stages 1 and 2 run on the build machine's own platform: their output
# (dist) is plain JS, and Bun crashes under QEMU emulation (SIGABRT) when an
# Apple Silicon Mac builds the amd64 image
# Stage 1: Dependencies
FROM --platform=$BUILDPLATFORM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS deps
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Stage 2: Builder
FROM --platform=$BUILDPLATFORM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NODE_ENV=production
RUN bun run build

# Stage 3: Production dependencies, apart from the app: only node_modules goes
# into the image, so its layer stays the same until bun.lock changes
FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS production-deps
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Stage 4: Production. From large and rarely changed to small and often
# changed: after the first changed layer, Docker downloads all others again,
# even if they are the same
FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS production
WORKDIR /app

# The how-to videos (UX-085), each in a layer of its own and before all else:
# they rarely change, and no release or package update makes servers download
# them again
COPY guides/ausleihen.* ./guides/
COPY guides/einstellen.* ./guides/
COPY guides/nachbestellen.* ./guides/

COPY --from=production-deps /app/node_modules ./node_modules

# Security fixes newer than the base image: every build takes the current
# Alpine updates (e.g. openssl), so a new release picks up what the daily
# image scan (.github/workflows/audit.yml) reports
# The log has the time of the build in it and would make each layer different
# su-exec: run.sh hands the app to the user "bun" (SEC-008)
RUN apk upgrade --no-cache && apk add --no-cache su-exec && rm -f /var/log/apk.log

ENV NODE_ENV=production

# With the app's version, so not before the dependencies
COPY package.json bun.lock ./

# Copy built assets
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public

# Copy necessary config files
COPY drizzle.config.ts ./
COPY tsconfig.json ./
COPY vite.config.ts ./
COPY server.ts ./
# server.ts adds the security headers to static files; the scripts log too
COPY src/lib/log.ts ./src/lib/log.ts
COPY src/lib/securityHeaders.ts ./src/lib/securityHeaders.ts
COPY run.sh ./
RUN chmod +x run.sh

# Copy drizzle migrations if they exist
COPY src/drizzle ./src/drizzle

# Schema migrations and one-off data tasks, run by run.sh at startup
COPY src/db.ts ./src/db.ts
COPY src/repositories/maintenance.ts ./src/repositories/maintenance.ts
COPY scripts/migrate.ts ./scripts/migrate.ts
COPY scripts/maintenance.ts ./scripts/maintenance.ts

# Shrinks images stored before uploads were shrunk, when an admin runs it (OPS-007)
COPY src/lib/imageSize.ts src/lib/imageShrink.ts ./src/lib/
COPY scripts/shrink-images.ts ./scripts/shrink-images.ts

EXPOSE 80

# With sh: the base image would hand a bare script to Bun, whose shell has no exec
CMD ["/bin/sh", "/app/run.sh"]