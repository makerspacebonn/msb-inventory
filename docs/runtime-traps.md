# Runtime traps

A checklist in the form **When you do X → check Y → why**. Every entry names its source and the library version it applies to. Mark superseded entries with ~~strikethrough~~ and a pointer to the replacement; don't delete them.
Cross-project traps also go into the playbook: `ai-development-skill/docs/lessons-learned.md`.

Moved here from the CLAUDE.md "Session Learnings" log on 2026-11-12. Where the original note named no version, the column shows the version in `package.json` on that move date (marked "≤"), meaning "seen at or before this version".

## Database (Drizzle, better-auth schema)

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| change the formula of a generated column (e.g. `search_vector`) | a generated column only takes IMMUTABLE functions (`array_to_string` is STABLE: wrap it), and dropping the column drops its indexes, so the migration recreates them. `drizzle-kit push` would have kept the old formula silently; dev now uses migrations too (`bun db:migrate`) | UX-061 | drizzle-kit ≤0.31.11, Postgres 17 · 2026-12-13 |
| change `src/drizzle/schema.ts` | run `bun db:generate` and commit the migration; production applies migrations only (`scripts/migrate.ts`) | production ran `push --force` until 0.3.0, and the old migration chain could no longer build a fresh db (`searchable_text` typed `tsvector`, a file missing from the journal), so it was replaced by `0000_baseline.sql` | drizzle-kit 0.31.11 · 2026-11-12 |
| generate a migration non-interactively | `drizzle-kit generate` stops with "Interactive prompts require a TTY" when it must ask about a rename; run it in a real terminal | migration switch | drizzle-kit 0.31.11 · 2026-11-12 |
| change the auth schema | better-auth needs 4 tables: `users`, `sessions`, `accounts`, `verifications`, with its column names | better-auth migration | better-auth ≤1.7.18 · 2026-01-17 |
| delete users | sessions and accounts FK to users with `ON DELETE CASCADE`; no manual cleanup | better-auth migration | better-auth ≤1.7.18 · 2026-01-17 |
| touch the users table | keep `role`, `banned`, `banReason`, `banExpires` (admin plugin, RBAC, AUTH-005) | better-auth migration | better-auth ≤1.7.18 · 2026-01-17 |
| run a command in the app container (`docker compose exec`) that writes files | add `-u bun`: exec runs as root, and the app (user `bun`, SEC-008) can't add to a folder root created; the next start hands such files back | su-exec in `run.sh`; e2e seed made `locations/` root's | 2026-12-12 |
| store an image name somewhere new (a column, or a key in changelog values) | add it to `ImageReferenceRepository.findReferencedNames` | the cleanup on the backup page deletes every image older than a day that this query doesn't name (OPS-004) | 2026-12-12 |
| remove a schema column | grep for it across repositories and inline types; derive types from the schema instead of writing them inline | `discordName` was removed from UserTable, but `ChangelogRepository` still selected it and broke `/changelog` | drizzle-orm ≤0.45.4 · 2026-01-17 |

## TanStack Start: routes and the server/client boundary

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| add an API route | use `createFileRoute` with `server.handlers`, exported as `Route` (not `createAPIFileRoute` / `APIRoute`); `/api/auth/*` is served by `src/routes/api/auth/$.ts` via `auth.handler(request)` | better-auth implementation | @tanstack/react-start ≤1.169.4 · 2026-01-17 |
| need the request in a server fn | it's `getRequest()` from `@tanstack/react-start/server`, not `getWebRequest()`; older docs are wrong | auth context | @tanstack/react-start ≥1.150 · 2026-01-17 |
| import server-only code (anything reading `process.env`, e.g. `src/lib/auth.ts`) from a client component or route file | wrap it in a `createServerFn` handler with a dynamic `await import()` (pattern below) | route files are bundled for client and server; a static import gives "Buffer is not defined" | @tanstack/react-start ≤1.169.4 · 2026-01-17 |
| add a server function with input | `.validator(input(schema))` from `src/lib/input.ts`, never `(x: T) => x` | a typed arrow function checks nothing at runtime; and with a bare zod schema TanStack turns its issues into a plain `Error`, which reaches the user as an unexpected error. `input()` throws INVALID_INPUT with zod's German message (SEC-006) | @tanstack/react-start 1.169.4, zod 4.6.7 · 2026-12-12 |
| provide auth state to child routes | the root route uses `createRootRouteWithContext<RouterContext>()` with `beforeLoad` calling a server fn | auth context | @tanstack/react-start ≤1.169.4 · 2026-01-17 |

```typescript
const getAuthContext = createServerFn().handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server")
  const { auth } = await import("@/src/lib/auth")
  const session = await auth.api.getSession({ headers: getRequest().headers })
  return { isLoggedIn: !!session?.user, userId: session?.user?.id ?? null }
})
```

## better-auth and OIDC (Kanidm)

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| add or reorder better-auth plugins | `tanstackStartCookies()` must be the **last** plugin | cookie handling breaks otherwise | better-auth ≤1.7.18 · 2026-01-17 |
| make a plugin optional | add it conditionally from env: `plugins: kanidmConfigured ? [genericOAuth({...})] : []` | better-auth implementation | better-auth ≤1.7.18 · 2026-01-17 |
| start a generic OAuth sign-in | providers are registered as social providers: `signIn.social({ provider: "<providerId>" })`; `genericOAuthClient()` / `signIn.oauth2()` no longer exist | upgrade to 1.7 | better-auth ≥1.7 · 2026 |
| configure the OAuth provider | whitelist `/api/auth/callback/{providerId}` exactly (was `/api/auth/oauth2/callback/{providerId}` before 1.7) | redirect mismatch | better-auth ≥1.7 · 2026 |
| read the session on the client | `useSession()` returns `{ data, isPending, refetch }`; no manual JWT/cookie code | better-auth implementation | better-auth ≤1.7.18 · 2026-01-17 |
| configure OIDC endpoints | `discoveryUrl` reads `.well-known/openid-configuration`; don't hard-code endpoints | better-auth implementation | better-auth ≤1.7.18 · 2026-01-17 |
| map OIDC claims to user fields | `mapProfileToUser` gets the full profile with custom claims; use `overrideUserInfo: true` to update on every login. To debug, temporarily log the profile (remove before commit, it contains personal data) | role mapping | better-auth ≤1.7.18 · 2026-01-18 |
| change a role at the provider | with `session.cookieCache.enabled: true` it may take 2 logins to apply ([better-auth#5772](https://github.com/better-auth/better-auth/issues/5772)) | role mapping | better-auth ≤1.7.18 · 2026-01-18 |
| link OAuth to existing email users | `account.accountLinking.enabled: true` and `trustedProviders: ["kanidm"]` | role mapping | better-auth ≤1.7.18 · 2026-01-18 |
| configure `emailAndPassword` or account linking | `POST /api/auth/sign-up/email` works whenever `emailAndPassword.enabled` is true, even with no signup form in the UI; keep it `enabled: devLoginEnabled` and `disableSignUp: true` | security audit: anyone could sign up and get a session, and with `requireLocalEmailVerified: false` a pre-registered email was linked to that member's Kanidm login (and admin role) | better-auth 1.7.18 · 2026-11-21 |
| check whether someone is an admin | use `sessionAccess` (`src/lib/sessionAccess.ts`), never `isAdmin(session.user)` on the server | the session's role is only what Kanidm said at the last login or check; `sessionAccess` asks Kanidm again after 15 minutes (SEC-010) | better-auth 1.7.30 · 2026-12-09 |
| add a better-auth plugin | look at the HTTP endpoints it adds under `/api/auth/` and block the ones the app doesn't use (`src/routes/api/auth/$.ts`) | the admin plugin opened `/api/auth/admin/*` (list users, set roles, impersonate) to every admin, without the app's own checks; unused, but reachable (SEC-010) | better-auth 1.7.30 · 2026-12-09 |
| refresh a Kanidm token | refresh at most once at a time per member | Kanidm rotates refresh tokens and ends the whole login when an old one comes again (`oauth2.rs`, "Attempt to reuse a refresh token detected"). A refresh gives a new id token with the member's current groups, but it isn't refused when someone lost access to the app; read from Kanidm's source, not tried against the server | Kanidm 1.12.3 · 2026-12-09 |
| rely on refreshing a member's Kanidm token later | expect it to fail once the member's Kanidm login (not the app login) is older than `authsession_expiry` (default 86400 s, on `idm_all_accounts`; the smallest value of all groups counts) or was ended: Kanidm answers 400 "The parent oauth2 session associated to this token is revoked". An app login reuses a running Kanidm login, so it can end hours later. A failed check pauses the admin rights until the next login (`users.admin_lapsed_at`) and says so | better-auth's refreshToken swallows Kanidm's reason ("Failed to refresh access token"); found in Kanidm's log | Kanidm 1.12.3, better-auth 1.7.30 · 2026-12-13 |
| allow a new way to log in, or change account linking | better-auth links an unknown OAuth identity to the account with the same email (implicit linking). For Kanidm, `allowKanidmLink` in `src/lib/auth.ts` allows that only for accounts without a Kanidm link (SEC-011) | otherwise a new Kanidm person with a reused email takes over someone's account, history and admin role | better-auth 1.7.30 · 2026-12-10 |
| read a member's Kanidm account | expect more than one row with `provider_id = 'kanidm'` and take the one updated last | Kanidm's ids for members changed in July 2026, so some members have an old account next to the current one. 0.5.19 took the first row, refreshed the dead old token and took an admin's rights away, even right after a new login | 0.5.19 · 2026-12-09 |

## Tests

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| run unit tests | `bun run test` (vitest), never `bun test`: that is Bun's native runner, which conflicts with Playwright | E2E setup | Bun ≤1.4.4, vitest ≤5.1.0 · 2026-01-17 |
| fake a session cookie in e2e | the token must be signed: `{token}.{base64(HMAC-SHA256(token, BETTER_AUTH_SECRET))}`, URL-encoded, `secure: false` over HTTP | better-auth validates the signature | better-auth ≤1.7.18 · 2026-01-17 |
| need a logged-in e2e user | pre-seed user + session in `scripts/seed-e2e-data.ts`, set the cookie in the Playwright fixture; much faster than UI login | E2E setup | @playwright/test ≤1.64.1 · 2026-01-17 |
| create users in e2e | use timestamped emails (`test-${Date.now()}@example.com`) so runs don't collide | E2E setup | 2026-01-17 |
| debug the e2e app from the host | it has no host port, so the dev server is never disturbed: look inside with `docker compose -p msb-e2e -f docker-compose.e2e.yml exec app-e2e wget -qO- http://localhost:3000/…`; for a browser add a port only for that session, never 3001 (the dev server's fixed port since 2026-12-14; before, vite moved to 3001 when 3000 was busy) | the e2e app on 3001 answered requests meant for the dev server (IPv6 to Docker, IPv4 to vite) | Docker Desktop, vite ≤7 · 2026-12-13 |
| check auth state in e2e | look for the user's name in the header (or the login button), not a feature button that may be missing on some pages or visible to everyone | UX-003 | 2026-02-05 |
| wait for "the next `/_serverFn/` request" in e2e | every logged-in page loads the user's label sheet (a GET server fn) on mount, focus and tab return; filter by method/body or wait for `networkidle` first. Production builds hash server fn ids, so the URL doesn't name the function | PRINT-007: the backup test caught the label sheet load instead of the backup POST | @tanstack/react-start 1.169.4 · 2026-11-27 |
| change data that tests share through one seeded user (e.g. the label sheet) | give each test its own seeded user (`loginAsLabelUser`), since parallel tests would see each other's changes; browser storage was per test context, the database isn't | PRINT-007 | 2026-11-27 |
| add a UI element shown on every page | existing e2e selectors may now match twice; make them more specific (`.first()` only as a last resort, see `e2e/README.md`) | UX-003 navbar button | 2026-02-05 |

## Client state (localStorage)

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| use localStorage | put the helper in `lib/` with an SSR guard (`typeof window === "undefined"`); load it in `useEffect` with an `isLoaded` flag to avoid hydration mismatches | UX-002 recent locations | React ≤19.3.1 · 2026-02-05 |
| add a text field to a page rendered on the server | use `Input` or `Textarea` from `components/ui`, not a bare `<input>`; with several fields in one value, change it with an updater function | text typed before React takes over is unknown to it: the next render puts the old value back, and a textarea that already had a text is reset at once. `useEarlyInput` passes the text to `onChange`, for several fields in the same moment. Test it by holding back the scripts (`e2e/tests/early-typing.spec.ts`) | UX-041 · React 19.3.1 · 2026-12-08 |
| select from cached data (e.g. recent locations) | validate the entry still exists (`fetchLocationById`); if not, drop it from the cache and show a toast | UX-002 | 2026-02-05 |
| cache a location path | compute it at save time: `locationPath.map(l => l.name).join(" → ")` | UX-002 | 2026-02-05 |
| add a prop to a shared component | make it optional with a default (`showRecentLocations = false`) so existing callers keep working | UX-002 | 2026-02-05 |

## iPhone Safari

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| open a dialog right after the user typed (a submit button that opens one, e.g. "Ist es eins von diesen?") | `await closeKeyboard()` (`src/lib/closeKeyboard.ts`) before showing it | Safari leaves the visible area shifted after the keyboard closes until the page scrolls; the dialog locks scrolling, so taps on its lower half land nowhere (no click event at all) while the ✕ at the top still works. Safari also takes the focus away on the tap and shrinks `innerHeight` with the keyboard, so neither shows whether it was up: watch `visualViewport` and scroll by its `offsetTop`. Chrome and Playwright WebKit don't show it, only a real iPhone | iOS Safari (version not noted), Radix Dialog · 2026-12-16 (UX-079) |

## Docker image and uploads

| When you… | Check… | Why / source | Version · date |
|---|---|---|---|
| build the amd64 image on an Apple Silicon Mac (`docker build --platform linux/amd64 .`) | stages that run Bun (`bun install`, `vite build`) keep `FROM --platform=$BUILDPLATFORM`; only the production stage is amd64 | Bun aborts under QEMU emulation (`qemu: uncaught target signal 6`, SIGABRT), the build hangs or fails | Bun 1.4.4 · 2026-11-15 |
| add a step to the production stage of the `Dockerfile` | large and rarely changed first, and no file with the build's time or a random value in it; compare two builds with `--no-cache`, all layers must have the same digest | CI builds without a cache. Releases are small only because the same content makes the same layer (`rewrite-timestamp`, `.github/workflows/main.yml`); a code change is 1.9 MB instead of 77 MB. After the first changed layer, Docker downloads all others again | BuildKit 0.35.1 · 2026-12-09 |
| print or log a database error | use `log.error(message, { error })`, never `String(error)` or the stack | Drizzle puts the values into the message and so into the stack, Postgres into `detail` and quoted into its data errors (class 22); Bun prints all of it for an uncaught error | Drizzle 0.45, Bun 1.4.5 · 2026-12-09 |
| put files under `SAVE_PATH` (backups, caches, exports) | `/img/$` is public and serves only image files directly inside `items/` or `locations/` (`imageContentType` in `src/lib/imagePaths.ts`); anything else there needs its own guarded route | security audit: backups in `SAVE_PATH/backups` were downloadable without login via `/img/backups/<name>.zip`, because the route served any file in the folder and fell back to the raw file when resizing failed | 2026-11-21 |
| upload an image (cropped data URL in a server-function POST) | encode it on the client within a byte budget (`encodeWithinBudget` in `src/lib/imageSize.ts`: 1600 px, then lower quality, then fewer pixels, until the data URL is ≤ 600 KB); a pixel limit alone isn't enough | the production proxy (nginxproxy/nginx-proxy 1.11.6) answered 413 to requests over nginx's default 1 MB. Full-size phone photos failed on iOS (2026-11-15); after the 1600 px limit, detailed photos (a full shelf) still made 1.5 MB+ and location images failed (2026-12-03). The limit is now 10 MB (measured 2026-12-03: 9 MB passes, 11 MB gets 413), set by `client_max_body_size 10m;` in `/etc/nginx/vhost.d/zeug.makerspacebonn.de` in the proxy's `nginx-data` volume; `default.conf` only shows an `include` of that file. Keep the client budget anyway: several new item pictures go in one save, and a new proxy setup starts at 1 MB again | 2026-12-03 |
| process a photo on a canvas | draw it straight into a canvas of the result's size, with crop, rotation and scale as one transformation (`getCroppedImg`); never use a canvas of the photo's full size | iOS Safari limits a canvas to 16,777,216 pixels and leaves larger ones empty without an error; a 48 MP phone photo is three times that. Simulated in `e2e/tests/too-large.spec.ts`, not measured on a device | UX-034 · 2026-12-08 |
| write a server function that can take more than a few seconds | below 60 seconds it just works; anything that grows with the data goes through `LongTasks` and `waitForTask`: start it, then ask for the result | Bun.serve closes connections after 10 seconds without data by default (`idleTimeout`, now 75 in `server.ts`), nginx after 60. The browser reported a failed backup that was then complete on the server. Not seen in the dev server, which is Vite's | Bun 1.4.5 · 2026-12-09 |
| change the proxy's `client_max_body_size` | change `MAX_REQUEST_BYTES` (`src/lib/requestSize.ts`) too: the browser checks requests against it before sending | a phone may report a stopped upload as a lost connection instead of 413, so the user would get no useful message | UX-034 · 2026-12-08 |
| check in a test which photo an `<img>` shows by its width | load `img.currentSrc` into a new `Image()` and read its `naturalWidth` (`expectWidth` in `e2e/tests/item-pictures.spec.ts`) | with `srcset` and width descriptors, `naturalWidth` is the file's width scaled by the chosen descriptor (an 80 px file chosen as `600w` reads as 68 or 102), so the check fails although the right photo is shown | Chromium (Playwright 1.65) · UX-043 · 2026-12-12 |
| fetch a URL that a user or the AI supplied, on the server | go through `checkLink`/`networkLinkCheck` (`src/lib/linkCheck.ts`) or the same rules: resolve the host and refuse non-public addresses and other ports, follow redirects by hand (`redirect: "manual"`) and check each hop, time limit, read no body | without it, the server can be pointed at the space's own network, localhost or cloud metadata (SSRF). Bun's `fetch` takes no `dispatcher`, so the address can't be pinned to the checked one | Bun 1.4.5 · AI-005 · 2026-12-12 |
| use the database in an e2e test | get it from `openDatabase()` (`e2e/fixtures/database.ts`) and never call `db.$client.end()` | with `fullyParallel`, a worker can run a file's `afterAll` and later get another test of the same file; an ended pool fails that test with "Cannot use a pool after calling end on the pool". There is one pool per worker, with `allowExitOnIdle`. Seen only in CI (2 workers), reproducible with `E2E_WORKERS=2` | Playwright 1.65, pg 8.23 · UX-045 · 2026-12-13 |
| add a condition to `ORDER BY` that may be absent | leave the term out (`orderBy(...terms)`), never put `sql\`false\`` or another constant in its place | Postgres refuses it with "non-integer constant in ORDER BY", so every query without the condition fails | Postgres 17, drizzle-orm 0.45 · UX-048 · 2026-12-13 |
| read a search parameter that may be just digits (`?q=1585`) | accept a number too in `validateSearch` and turn it into a string | TanStack Router parses search parameters as JSON, so `?q=1585` arrives as the number 1585, and a `typeof q === "string"` check silently drops it | @tanstack/react-router 1.171 · UX-048 · 2026-12-13 |
