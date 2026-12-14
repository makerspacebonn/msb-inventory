# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MSB Inventory is a full-stack TypeScript inventory management system for Makerspace Bonn. It tracks items and locations (hierarchical) with image upload, AI-powered item description (configurable models with fallback, [docs/AI.md](docs/AI.md)), and login via better-auth with Kanidm (OIDC).

## Gate

Run the fast check first; run the full gate only once it is clean. Both must pass before "done" or a commit.

```bash
# Fast check (lint + format)
bunx biome check .

# Full gate: lint, typecheck, unit tests, build, e2e; stops at the first failure
bun run gate
```

Evidence: `logs/gate.md` (result and counts per check, run time, git revision), written by every gate run. E2E runs in Docker (`scripts/e2e-test.sh`); its report is in `e2e/playwright-report`.

## Development Commands
**Always use bun, not npm.** Use `bun run <script>` for `test` and `build`: `bun test` and `bun build` are Bun built-ins (Bun's test runner and bundler), not this project's scripts.

```bash
bun dev               # Start app + postgres in Docker with hot reload (http://localhost:3001; fails if the port is taken)
bun dev:stop          # Stop Docker containers
bun dev:bg            # Restart dev server in background with logging (logs/dev.log)
bun dev:logs          # Tail the dev server log file
bun run gate          # Full quality gate, summary in logs/gate.md
bun run test          # Unit tests once (vitest)
bun dev:tests         # Same unit tests in watch mode
bun run test:e2e      # E2E tests (Playwright in Docker)
bun run typecheck     # tsc --noEmit
bun run build         # Production build
bun db:generate       # After a schema change: write the migration (commit it with the change)
bun db:migrate        # Apply new migrations to the dev db (bun dev does it at start); never push
```

Requires Docker. Create `.env` from `.env_example` before running. More setup notes: [docs/Development.md](docs/Development.md).

## Architecture

**Runtime:** Bun with TanStack Start (React 19 + file-based routing). Library choices: [docs/stack.md](docs/stack.md). Decisions: [docs/DECISIONS.md](docs/DECISIONS.md).

**Key Patterns:**

1. **Server Functions** - Type-safe RPC via `createServerFn()` from `@tanstack/react-start`
   ```typescript
   export const fetchItem = createServerFn()
     .validator(input(idSchema)) // always a schema via input() (SEC-006, fitness test)
     .handler(async ({ data: itemId }) => {
       return new ItemRepository().findById(itemId)
     })
   ```

2. **Repository Pattern** - Data access layer in `/src/repositories/`
   - `ItemRepository` - Item CRUD
   - `LocationRepository` - Location hierarchy management

3. **File-based Routing** - Routes in `/src/routes/`, auto-generated to `routeTree.gen.ts`. API routes and `/api/auth/*`: see runtime traps.

**Directory Structure:**
- `src/routes/` - TanStack Router pages
- `src/actions/` - Server functions (itemActions, locationActions, aiActions)
- `src/repositories/` - Database access layer
- `src/drizzle/` - Database schema and migrations
- `components/` - Shared React components (shadcn/ui based)
- `components/ui/` - Base UI primitives

**Database:** PostgreSQL with Drizzle ORM
- `ItemTable` - Inventory items with location references
- `LocationTable` - Hierarchical locations (self-referencing parentId)
- `UserTable` - better-auth users with role-based access control
- `SessionTable` - better-auth session management
- `AccountTable` - OAuth providers and credentials
- `VerificationTable` - Email verification and password reset tokens

**Image Handling:** Client-side compression (`browser-image-compression`) + cropping (`react-easy-crop`) before upload as base64.

## Runtime traps

Read [docs/runtime-traps.md](docs/runtime-traps.md) before touching these areas; add new traps there (dated, with library version), not here:
- **Server/client boundary:** server-only modules (`src/lib/auth.ts`, anything reading `process.env`) are imported dynamically inside a `createServerFn` handler, never statically in route files or components.
- **better-auth:** `tanstackStartCookies()` stays the last plugin; generic OAuth uses `signIn.social`; the callback URI is `/api/auth/callback/{providerId}`.
- **Request access:** `getRequest()` from `@tanstack/react-start/server`, not `getWebRequest()`.
- **E2E auth:** sessions are pre-seeded and the cookie is HMAC-signed with `BETTER_AUTH_SECRET`.

## Development Rules
- Use biome to check and autoformat the code
- E2E tests follow the guidelines in `e2e/README.md` (find elements by role/label, never let checks pass silently)
- Server functions that change data use `{ method: "POST" }`: the default is GET, which browsers and proxies may repeat on their own
- After changing `docs/Backlog.md`, run `bun run backlog:summary` to update `docs/BacklogSummary.md` (the gate fails on a stale one, since its links point at line numbers); for a short backlog list, show that file
- Run `bun run security:scan` (Trivy on the production image, `bun audit` on all dependencies) after changing dependencies or the Dockerfile, and whenever the last entry in `docs/SecurityScans.md` is older than 30 days; report what it finds
- Schema changes ship as a migration from `bun db:generate`; production runs `scripts/migrate.ts` at start (via `run.sh`) and never `push`
- Server functions fail with `AppError` (`src/lib/errors.ts`); the client shows errors with `showError`/`errorMessage`, never a raw `error.message`
- Server code logs with `log` (`src/lib/log.ts`), never `console`; pass ids and codes, no names or texts people wrote ([docs/Logs.md](docs/Logs.md))
- One level of abstraction per function: a handler or component reads as named steps ("check access, load, plan, save"); geometry, parsing, paths and formatting live in named helpers, pure ones with unit tests ([example](docs/Development.md#one-level-of-abstraction-per-function), ARCH-007)
- Releases go through the `/release` command (`.claude/commands/release.md`); CI (`.github/workflows/main.yml`) builds the image while lint, unit and e2e tests run, and pushes it to GHCR only when all pass (OPS-008)

## Commit Messages

Conventional commits: `type(scope): description`, imperative mood, first line under 72 characters, backlog ID (e.g. `UX-033`) in scope or subject.

**Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`, `revert`

- ONLY COMMIT WHEN REQUESTED BY THE USER OR AFTER ASKING FOR PERMISSION
- No Claude Code mentions, attribution, or "Generated with" footers

**Examples:** `feat(items): add image upload functionality`, `fix(locations): correct sorting order`, `chore(deps): update dependencies`
