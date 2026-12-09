# Server logs

The server writes one format to the container's output (ARCH-011, `src/lib/log.ts`):

```
2026-12-09T10:00:00.000Z WARN  K7Q2-M9XD AI model failed model=openwebui/gemma4:26b reason="no answer within 35 s"
2026-12-09T10:00:00.900Z INFO  K7Q2-M9XD POST /_serverFn/… 200 ms=36120 functions=describeImageFn
```

Time (UTC), level, id of the request (`-` outside of requests), message, details.

## Finding a reported error

Users see an id like `K7Q2-M9XD` with an unexpected error. It is the id of the request, so this shows the error and everything that happened before it in the same request:

```bash
docker compose logs --no-log-prefix | grep K7Q2-M9XD
```

Without an id, search by time and by the name of the server function. Requests refused on purpose (no login, not found, too large) are logged as `… refused code=…`.

## Level

`LOG_LEVEL` in the server's environment, then restart the container. An unknown level stops the start.

| Level | Adds |
|---|---|
| `error` | unexpected errors, with stack and causes |
| `warn` | requests answered with 500 or above, AI models that failed |
| `info` (default) | every request except pictures, refused requests, printed labels, start |
| `debug` | pictures, database queries without their values, static files |

## What is never logged

Who sent a request, IP addresses, the part of an address after `?` (searches, login codes), account ids, values of database queries, groups from the login service, the AI's answers. Email addresses, tokens and the values of settings ending in `SECRET`, `PASSWORD`, `KEY` or `TOKEN` are removed from every line.

Names and descriptions can't be recognised automatically: don't pass them to `log`. Server code can't use `console` (Biome's `noConsole`); what libraries print is brought into the same format in production, of objects only the type.

## How long logs are kept

About 14 days on the production server (PRIV-005, set up 2026-12-09). Docker's default `json-file` only limits by size, so the containers of the app, the database and the proxy write to journald:

```yaml
    logging:
      driver: journald
      options:
        tag: "docker/{{.Name}}"
```

- `/etc/systemd/journald.conf.d/retention.conf`: `MaxRetentionSec=14day` and `MaxFileSec=1day`. journald only deletes whole files, which by default can cover a month. This applies to everything in the server's journal
- `/etc/rsyslog.d/10-docker.conf`: `:syslogtag, startswith, "docker/" stop`. Otherwise rsyslog copies the lines to `/var/log/syslog`, which has its own retention

`docker logs` works as before. When the period changes, change it in [Datenschutz.md](Datenschutz.md) too.
