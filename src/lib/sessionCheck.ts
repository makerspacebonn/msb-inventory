const MIN_WAIT = 30_000
const MAX_WAIT = 24 * 60 * 60 * 1000

/**
 * How long to wait before asking the server whether the session has ended:
 * until just after it expires. At least 30 seconds, in case this device's
 * clock is ahead of the server's; at most a day, as timers can't wait longer
 * than 24 days
 */
export function msUntilSessionCheck(expiresAt: Date, now: Date): number {
  const wait = expiresAt.getTime() - now.getTime() + 1000
  return Math.min(Math.max(wait, MIN_WAIT), MAX_WAIT)
}
