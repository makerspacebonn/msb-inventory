import type { UserRepository } from "../repositories/UserRepository"
import { KEEP_EXPIRED_SESSIONS_DAYS } from "./sessionRetention"

const DAY = 24 * 60 * 60 * 1000

/** Removes sessions that expired long enough ago; returns how many */
export function removeExpiredSessions(
  users: Pick<UserRepository, "removeSessionsExpiredBefore">,
  now: Date,
): Promise<number> {
  return users.removeSessionsExpiredBefore(
    new Date(now.getTime() - KEEP_EXPIRED_SESSIONS_DAYS * DAY),
  )
}
