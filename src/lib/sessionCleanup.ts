import { lt } from "drizzle-orm"
import type { Database } from "../db"
import { SessionTable } from "../drizzle/schema"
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
