#!/bin/sh
set -e

# SEC-008: the app runs as the unprivileged user "bun". The container starts
# as root only to hand the data folder to that user (older versions wrote it
# as root, and so may `docker compose exec`), then switches to it for good;
# a non-root user keeps no capabilities.
if [ "$(id -u)" = 0 ]; then
  if [ -n "$SAVE_PATH" ]; then
    mkdir -p "$SAVE_PATH"
    find "$SAVE_PATH" ! -user bun -exec chown bun:bun {} +
  fi
  export HOME=/home/bun
  exec su-exec bun:bun /bin/sh "$0" "$@"
fi

bun scripts/migrate.ts
bun scripts/maintenance.ts
exec bun run server.ts --port 80 --host 0.0.0.0
