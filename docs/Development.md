
# Development infos
## running the app
you will need to have [Docker](https://www.docker.com/) installed on your system.

The runtime used is [Bun](https://bun.sh/). But it will be run in a container, so you shoukd not have to install it. (Although you do, because i wrote all the commands to be run by bun. or you copy them from the [package.jscon](../package.json))

After cloning, install the packages once:
```bash
bun install
```
This also switches on the commit check (`.githooks/pre-commit`): a commit whose files have lint or format problems is stopped, and `bunx biome check --write .` fixes most of them. Package versions younger than a day are not installed (`bunfig.toml`), so a compromised release has time to be spotted first.

To run the app and postgres in a container run this:
```bash
bun dev
```
Bun will run the app in watch mode, so it will restart on file changes. The app also runs a migration on startup, so the db will be updated if needed.

you can load the app in a local browser at http://localhost:3001

Before the first start, create a file called ```.env``` in the root directory of the project:
```bash
cp .env_example .env && chmod 600 .env
```
Then set `POSTGRES_PASSWORD` (e.g. from `openssl rand -hex 24`) and `BETTER_AUTH_SECRET` in it. The database is created with this password on the first start and can only be reached from your own computer.

To change the password later, change it in the database first and then in `.env`:
```bash
docker exec -it makerspace-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\\password"'
```

The database will be stored in a volume, so it will persist even if the container is removed. To remove the database, you can remove the volume with:
```bash
docker volume rm msb-inventory_postgres-17-data
```

The local database and the tests use the same major version of Postgres as the production server (17, since 2026-12-09). Data from before, in Postgres 15, stays in the old volume `msb-inventory_postgres-data`. To take it along, dump it before pulling the change, and restore it after the first start:
```bash
docker exec makerspace-db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > dev.dump
docker compose up postgres -d --wait   # with the new docker-compose.yml
docker exec -i makerspace-db sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < dev.dump
rm dev.dump
```

While developing, run the unit tests in watch mode; they restart on file changes:
```bash
bun dev:tests
```

Before a change counts as ready, run the quality gate:
```bash
bun run gate
```
It runs lint and format (biome), a check that `docs/BacklogSummary.md` is up to date, the type check, the unit tests, the build and the e2e tests in that order and stops at the first failure. The summary with the result and counts of each check is written to `logs/gate.md`. Below it are notes on known vulnerabilities and waiting updates; they never fail the gate ([Updates.md](Updates.md)).

To stop the app and postgres run this:
```bash
bun dev:stop
```

## Kanidm: what the app relies on

Login is through Kanidm (OIDC); `scripts/setup-kanidm-oauth.sh` registers the app. The app relies on:

- **`sub` is the member's permanent identity.** A login belongs to the app account linked to that `sub`, also when the email changes (SEC-011). Kanidm uses the person's UUID; it changes only if the person is created again in Kanidm. Members' ids did change once in July 2026, for a reason we don't know.
- **`email` is real and verified.** It is used only for an identity the app doesn't know yet: it is then linked to the account with that email, but only if that account has no Kanidm link yet. Otherwise the login is refused, and an admin removes the old link on the person's page ("Login-Verknüpfungen", "Lösen"); the next login links again.
- **`groups` contains `KANIDM_ADMIN_GROUP`** for admins, through a claim map (`.env_example`), and refresh tokens work, so admin rights can be confirmed every 15 minutes (SEC-010).
- **Redirect URI** `{BETTER_AUTH_URL}/api/auth/callback/kanidm`, PKCE on, scopes `openid email profile`.

## Shrinking stored images

Uploads are stored at most 1600 px on the longest side (`MAX_IMAGE_SIDE`); the browser shrinks them, the server shrinks whatever arrives larger. Images stored before 2026-11-15 can be bigger. `scripts/shrink-images.ts` shrinks those under their own names (OPS-007); it only reports unless called with `--apply`:

```bash
docker compose exec -u bun <app> bun scripts/shrink-images.ts          # what would change
docker compose exec -u bun <app> bun scripts/shrink-images.ts --apply  # shrink them
```

Backups made before keep the originals until they are deleted.

## One level of abstraction per function
A handler or component tells *what* happens as a few named steps; *how* each step works sits one level down, in a helper with a clear name (ARCH-007). Mixed levels make you read coordinates and string building to find out what a function is for.

Before: the flow and its details are interleaved.
```ts
handler(async ({ data }) => {
  await requireEditor()
  const location = await repo.findById(data.id)
  const markers = location.children.flatMap((c) =>
    c.marker ? [{ id: c.id, x: c.marker.x * scale, y: c.marker.y * scale }] : [],
  )
  // … 30 more lines of marker and file details …
})
```

After: the handler reads as steps; the pure step is unit-tested on its own.
```ts
handler(async ({ data }) => {
  await requireEditor()
  const location = await repo.findById(data.id)
  const markers = scaledMarkers(location.children, scale)
  return saveReplacedImage(location, markers)
})
```

Signs a function mixes levels: a loop or arithmetic next to a call that names a business step, a comment that explains a block (make it a function with that name), or the same small expression written twice.

## used tools
- [Bun](https://bun.sh/) - to run the app built in typescript
- [Docker](https://www.docker.com/) - to run the app in a container
- [drizzle](https://drizzle.team/) - the database connector
- [TanStack Start](https://tanstack.com/start) - as a web framework
- [biome](https://biomejs.dev) - linter und formatter

- https://github.com/dhruvasagar/react-native-image-draw
