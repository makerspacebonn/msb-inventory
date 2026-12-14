/* Lendings are agreed in Bonn time (LEND-001) */
import { BONN_TIME_ZONE } from "../bonnTime"

const wallClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: BONN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

const DATETIME_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

/** "2026-12-14T18:00", as a datetime-local field shows a moment in Bonn */
export function toBonnInput(moment: Date): string {
  return wallClock.format(moment).replace(" ", "T")
}

/**
 * The moment a datetime-local value means in Bonn, or null when it isn't
 * one: malformed, or a time skipped when the clocks go forward
 */
export function fromBonnInput(value: string): Date | null {
  const asUtc = wallTimeAsUtc(value)
  if (asUtc === null) return null
  const result = new Date(asUtc - offsetNear(asUtc))
  return isWallTime(result, value) ? result : null
}

/** The wall time read as if it were UTC, or null when it's malformed */
function wallTimeAsUtc(value: string): number | null {
  const match = DATETIME_LOCAL.exec(value)
  if (!match) return null
  const [y, m, d, h, min] = match.slice(1).map(Number)
  return Date.UTC(y, m - 1, d, h, min)
}

/**
 * Bonn's offset for a wall time read as UTC: guessed at that moment, then
 * taken again at the guess, as near a clock change the two can differ
 */
function offsetNear(asUtc: number): number {
  const guess = asUtc - bonnOffset(asUtc)
  return bonnOffset(guess)
}

/** Whether Bonn's clocks show the value at the moment (not skipped, real) */
function isWallTime(moment: Date, value: string): boolean {
  return toBonnInput(moment) === value
}

/** Bonn's offset to UTC at a moment, in milliseconds */
function bonnOffset(moment: number): number {
  // Wall clock minutes only: start from the moment's whole minute
  const minute = moment - (((moment % 60_000) + 60_000) % 60_000)
  const [y, m, d, h, min] = toBonnInput(new Date(minute))
    .split(/[-T:]/)
    .map(Number)
  return Date.UTC(y, m - 1, d, h, min) - minute
}

/** "2026-12-17" three days after "2026-12-14" */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
