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
import { backupsDir, removeExpiredBackups } from "./lib/backupCleanup"
import { syncDiscordNow } from "./lib/discordSync"
import { log } from "./lib/log"
import { smtpMailer } from "./lib/mailer"
import { sendReminders } from "./lib/reminderJob"
import { withRequestLog } from "./lib/requestLog"
import { DAY, HOUR, MINUTE, scheduleEvery } from "./lib/schedule"
import { NONCE_HEADER, newNonce, securityHeaders } from "./lib/securityHeaders"
import { serverConfig } from "./lib/serverConfig"
import { removeExpiredSessions } from "./lib/sessionCleanup"
import { checkSettings } from "./lib/settings"
import { ReminderRepository } from "./repositories/ReminderRepository"
import { UserRepository } from "./repositories/UserRepository"

// A missing or wrong setting stops the start with a list of all problems,
// instead of failing later (SEC-007)
checkSettings(process.env, import.meta.env.PROD)

// The dev server loads this file again after changes: one schedule at a time
const cleanUps = [
  scheduleEvery(DAY, "Removed expired sessions", (now) =>
    removeExpiredSessions(new UserRepository(), now),
  ),
  // Lendings in the Discord channel (LEND-012): announced ones once they
  // start, returns posted a week ago deleted, and what failed tried again
  scheduleEvery(5 * MINUTE, "Brought the Discord channel up to date", () =>
    syncDiscordNow(),
  ),
  // Not on a developer's machine: the files there are theirs to delete
  ...(import.meta.env.PROD
    ? [
        scheduleEvery(DAY, "Removed expired backups", (now) =>
          removeExpiredBackups(backupsDir(), now),
        ),
      ]
    : []),
]
// Reminders for returns, when email is set up (LEND-007). Hourly, so they
// go out soon after 8 o'clock; each is sent once. Marks are kept a while
// longer than any lending runs
const KEEP_REMINDER_MARKS = 60 * DAY
const { mail, baseUrl } = serverConfig()
if (mail) {
  const mailer = smtpMailer(mail.smtpUrl, mail.from)
  const store = new ReminderRepository(db)
  cleanUps.push(
    scheduleEvery(HOUR, "Sent reminder emails", (now) =>
      sendReminders({ store, mailer, baseUrl, now }),
    ),
    scheduleEvery(DAY, "Forgot old reminder marks", (now) =>
      store.removeSentBefore(new Date(now.getTime() - KEEP_REMINDER_MARKS)),
    ),
  )
} else {
  log.info("Reminder emails are off: SMTP_URL and MAIL_FROM are not set")
}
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
