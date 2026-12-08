import { lt } from "drizzle-orm"
import type { Database } from "../db"
import { SessionTable } from "../drizzle/schema"

const DAY = 24 * 60 * 60 * 1000

/**
 * How long an expired login session is kept, with its IP address and browser.
 * Also stated in docs/Datenschutz.md
 */
export const KEEP_EXPIRED_SESSIONS_DAYS = 30

/** Removes sessions that expired long enough ago; returns how many */
export async function removeExpiredSessions(
  database: Database,
  now: Date,
): Promise<number> {
  const before = new Date(now.getTime() - KEEP_EXPIRED_SESSIONS_DAYS * DAY)
  const removed = await database
    .delete(SessionTable)
    .where(lt(SessionTable.expiresAt, before))
    .returning({ id: SessionTable.id })
  return removed.length
}

/**
 * Runs the clean-up now and then once a day. A failure is only logged: the
 * next run catches up. Returns a function that stops it
 */
export function scheduleSessionCleanup(
  removeExpired: (now: Date) => Promise<number>,
): () => void {
  const run = async () => {
    try {
      const count = await removeExpired(new Date())
      if (count > 0) console.log(`Removed ${count} expired sessions`)
    } catch (error) {
      console.error("Removing expired sessions failed:", error)
    }
  }
  void run()
  const timer = setInterval(run, DAY)
  // Doesn't keep the process alive when the server stops
  timer.unref()
  return () => clearInterval(timer)
}
