// Custom server entry: same as TanStack Start's default entry, but a client
// that disconnects mid-request (reload, closed tab, cancelled fetch) is not
// logged as an unhandled error (withRequestLog).
// Since @tanstack/start-server-core 1.169.19 the handler rejects with
// request.signal.reason on disconnect, which ends up as a console.error and a
// 500. Upstream: https://github.com/TanStack/router/issues/7991 and #8521.
import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server"
import { db } from "./db"
import { BACKUPS_DIR, removeExpiredBackups } from "./lib/backupCleanup"
import { withRequestLog } from "./lib/requestLog"
import { scheduleDaily } from "./lib/scheduleDaily"
import { NONCE_HEADER, newNonce, securityHeaders } from "./lib/securityHeaders"
import { removeExpiredSessions } from "./lib/sessionCleanup"
import { checkSettings } from "./lib/settings"

// A missing or wrong setting stops the start with a list of all problems,
// instead of failing later (SEC-007)
checkSettings(process.env, import.meta.env.PROD)

// The dev server loads this file again after changes: one schedule at a time
const cleanUps = [
  scheduleDaily("expired sessions", (now) => removeExpiredSessions(db, now)),
  // Not on a developer's machine: the files there are theirs to delete
  ...(import.meta.env.PROD
    ? [
        scheduleDaily("expired backups", (now) =>
          removeExpiredBackups(BACKUPS_DIR, now),
        ),
      ]
    : []),
]
import.meta.hot?.dispose(() => {
  for (const stop of cleanUps) stop()
})

const startFetch = createStartHandler(defaultStreamHandler)

/**
 * Adds the security headers to a response. A fresh nonce per request goes
 * into the CSP and, via a request header, to `getRouter` (`src/router.tsx`),
 * which puts it on TanStack's inline scripts.
 */
async function withSecurityHeaders(
  request: Request,
  handle: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  const nonce = newNonce()
  const headers = new Headers(request.headers)
  // Set here, never taken from the client
  headers.set(NONCE_HEADER, nonce)
  // Copy method, body and signal explicitly: in the vite dev server the
  // request is srvx's NodeRequest, not a native Request, and
  // `new Request(request, init)` reads it as a URL, which turns every POST
  // into a body-less GET (server functions then answer 405)
  const hasBody = request.method !== "GET" && request.method !== "HEAD"
  const forwarded = new Request(request.url, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    signal: request.signal,
    // Required by fetch for a streamed body
    duplex: hasBody ? "half" : undefined,
  } as RequestInit)
  const response = await handle(forwarded)

  const secured = new Response(response.body, response)
  for (const [name, value] of Object.entries(
    securityHeaders({ nonce, production: import.meta.env.PROD }),
  )) {
    // A route that sets its own value (e.g. nosniff on images) keeps it
    if (!secured.headers.has(name)) secured.headers.set(name, value)
  }
  return secured
}

export default createServerEntry({
  fetch: (request, requestOpts) =>
    withRequestLog(request, () =>
      withSecurityHeaders(request, (req) => startFetch(req, requestOpts)),
    ),
})
