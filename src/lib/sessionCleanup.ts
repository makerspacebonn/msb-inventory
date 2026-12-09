import { lt } from "drizzle-orm"
import type { Database } from "../db"
import { SessionTable } from "../drizzle/schema"
import { log } from "./log"
import { KEEP_EXPIRED_SESSIONS_DAYS } from "./sessionRetention"

const DAY = 24 * 60 * 60 * 1000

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
      if (count > 0) log.info("Removed expired sessions", { count })
    } catch (error) {
      log.error("Removing expired sessions failed", { error })
    }
  }
  void run()
  const timer = setInterval(run, DAY)
  // Doesn't keep the process alive when the server stops
  timer.unref()
  return () => clearInterval(timer)
}
