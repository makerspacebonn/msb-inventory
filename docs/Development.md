
# Development infos
## running the app
you will need to have [Docker](https://www.docker.com/) installed on your system.

The runtime used is [Bun](https://bun.sh/). But it will be run in a container, so you shoukd not have to install it. (Although you do, because i wrote all the commands to be run by bun. or you copy them from the [package.jscon](../package.json))

To run the app and postgres in a container run this:
```bash
bun dev
```
Bun will run the app in watch mode, so it will restart on file changes. The app also runs a migration on startup, so the db will be updated if needed.

you can load the app in a local browser at http://localhost:3000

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
It runs lint and format (biome), a check that `docs/BacklogSummary.md` is up to date, the type check, the unit tests, the build and the e2e tests in that order and stops at the first failure. The summary with the result and counts of each check is written to `logs/gate.md`.

To stop the app and postgres run this:
```bash
bun dev:stop
```

## used tools
- [Bun](https://bun.sh/) - to run the app built in typescript
- [Docker](https://www.docker.com/) - to run the app in a container
- [drizzle](https://drizzle.team/) - the database connector
- [TanStack Start](https://tanstack.com/start) - as a web framework
- [biome](https://biomejs.dev) - linter und formatter

- https://github.com/dhruvasagar/react-native-image-draw
