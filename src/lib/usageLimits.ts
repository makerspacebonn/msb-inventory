import { AppError, type ErrorCode } from "./errors"
import { type Limit, RateLimit } from "./rateLimit"

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

// Per person (SEC-005). Far above normal use: until December 2026, nobody
// added more than 24 items in an hour or 76 in a day
export const AI_LIMITS: readonly Limit[] = [
  { count: 60, windowMs: HOUR },
  { count: 200, windowMs: DAY },
]
export const UPLOAD_LIMITS: readonly Limit[] = [
  { count: 300, windowMs: HOUR },
  { count: 1000, windowMs: DAY },
]

/** "in 5 Minuten", "in 3 Stunden": rounded up, so it isn't too early */
export function formatWait(ms: number): string {
  const minutes = Math.ceil(ms / 60_000)
  if (minutes <= 1) return "in einer Minute"
  if (minutes < 60) return `in ${minutes} Minuten`
  const hours = Math.ceil(minutes / 60)
  return hours === 1 ? "in einer Stunde" : `in ${hours} Stunden`
}

function usageCheck(limits: readonly Limit[], code: ErrorCode, what: string) {
  const uses = new RateLimit(limits)
  return (userId: string | null, now = Date.now()) => {
    // Only for guarded functions; without a user, everyone shares one limit
    const wait = uses.take(userId ?? "", now)
    if (wait > 0) {
      throw new AppError(
        code,
        `${what} Bitte versuche es ${formatWait(wait)} erneut.`,
      )
    }
  }
}

/** Counts one AI request of a person; throws when they've had too many */
export const takeAiRequest = usageCheck(
  AI_LIMITS,
  "AI_RATE_LIMITED",
  "Du hast die KI sehr oft genutzt und dein Limit erreicht.",
)

/** Counts one uploaded photo of a person; throws when they've had too many */
export const takeUpload = usageCheck(
  UPLOAD_LIMITS,
  "RATE_LIMITED",
  "Du hast sehr viele Bilder hochgeladen und dein Limit erreicht.",
)
