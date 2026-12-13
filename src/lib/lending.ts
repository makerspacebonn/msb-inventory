import { formatMoment } from "./formatMoment"

/** Lendings are agreed in Bonn time (LEND-001) */
export const LENDING_TIME_ZONE = "Europe/Berlin"

const wallClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: LENDING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** "2026-12-14T18:00", as a datetime-local field shows a moment in Bonn */
export function toBonnInput(moment: Date): string {
  return wallClock.format(moment).replace(" ", "T")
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

/**
 * The moment a datetime-local value means in Bonn, or null when it isn't
 * one: malformed, or a time skipped when the clocks go forward
 */
export function fromBonnInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const [y, m, d, h, min] = match.slice(1).map(Number)
  const asUtc = Date.UTC(y, m - 1, d, h, min)
  let moment = asUtc - bonnOffset(asUtc)
  // Near a clock change the offset at the result can differ from the guess
  moment = asUtc - bonnOffset(moment)
  const result = new Date(moment)
  return toBonnInput(result) === value ? result : null
}

/** How long a new lending lasts unless the borrower picks another end */
export const DEFAULT_LENDING_DAYS = 7

/**
 * What the end of a new lending is set to at first: the end of the day a
 * week from today, counted in Bonn calendar days
 */
export function defaultDueInput(now: Date): string {
  return endOfBonnDay(now, DEFAULT_LENDING_DAYS)
}

/** The last minute of the Bonn day some calendar days after now's */
function endOfBonnDay(now: Date, days: number): string {
  const [y, m, d] = toBonnInput(now).slice(0, 10).split("-").map(Number)
  const day = new Date(Date.UTC(y, m - 1, d + days))
  return `${day.toISOString().slice(0, 10)}T23:59`
}

/**
 * The end a new lending starts with: the usual one, or the latest the
 * item allows when that's sooner
 */
export function initialDue(
  now: Date,
  allowed: DueWindow,
): { day: string; time: string } {
  const usual = defaultDueInput(now)
  const day = usual.slice(0, 10)
  if (isDueDay(day, allowed)) {
    return { day, time: clampDueTime(day, usual.slice(11), allowed) }
  }
  return { day: allowed.lastDay ?? day, time: allowed.lastTime ?? "23:59" }
}

/** Who has a lent item, for lending admins only (LEND-003) */
export type Borrower = { name: string | null; email: string | null }

/** A lending as everyone may see it: until when, and whether it's yours */
export type ItemLending = {
  dueAt: Date
  /** The person looking at the page borrowed it */
  mine: boolean
  /** Who has it; only for those who may manage lendings, else null */
  borrower: Borrower | null
}

/** Whether a lending should be back by now */
export function isOverdue({ dueAt }: { dueAt: Date }, now: Date): boolean {
  return dueAt.getTime() < now.getTime()
}

export type DueCheck = { ok: true; dueAt: Date } | { ok: false; error: string }

/**
 * The latest end an item's maximum lending period allows (LEND-002): the
 * end of the last of its days, counted in Bonn calendar days
 */
export function latestDue(now: Date, maxDays: number | null): Date | null {
  return maxDays === null ? null : fromBonnInput(endOfBonnDay(now, maxDays))
}

/**
 * The end a borrower entered, if it's a real moment still to come and
 * within the item's maximum lending period
 */
export function checkDue(
  value: string,
  now: Date,
  maxDays: number | null = null,
): DueCheck {
  const dueAt = fromBonnInput(value)
  if (!dueAt) return { ok: false, error: "Bitte Datum und Uhrzeit angeben." }
  if (dueAt.getTime() <= now.getTime()) {
    return { ok: false, error: "Die Rückgabe muss in der Zukunft liegen." }
  }
  const latest = latestDue(now, maxDays)
  if (maxDays !== null && latest && dueAt.getTime() > latest.getTime()) {
    return {
      ok: false,
      error: `Dieses Item darf höchstens ${daysText(maxDays)} ausgeliehen werden.`,
    }
  }
  return { ok: true, dueAt }
}

/** "1 Tag", "14 Tage" */
export function daysText(days: number): string {
  return days === 1 ? "1 Tag" : `${days} Tage`
}

/** What the item page says about a lending (LEND-001) */
export function lentNotice(
  lending: Pick<ItemLending, "dueAt" | "mine">,
  now: Date,
): string {
  const until = `${formatMoment(lending.dueAt)} Uhr`
  const late = isOverdue(lending, now)
  if (lending.mine) {
    return late
      ? `Du hast es ausgeliehen. Es sollte seit ${until} zurück sein.`
      : `Du hast es ausgeliehen, bis ${until}.`
  }
  return late ? `Es sollte seit ${until} zurück sein.` : `Bis ${until}.`
}

/** Until when a borrowed item is due, in the borrower's overview */
export function dueLine(dueAt: Date, now: Date): string {
  const until = `${formatMoment(dueAt)} Uhr`
  return isOverdue({ dueAt }, now)
    ? `Sollte seit ${until} zurück sein`
    : `Zurück bis ${until}`
}

/**
 * The days and times a lending can end on (LEND-002), as Bonn dates
 * ("2026-12-14") and times ("18:00"): from now until the latest end, if the
 * item has one. The calendar offers only these days
 */
export type DueWindow = {
  firstDay: string
  /** The last day the item may be back; null: no limit */
  lastDay: string | null
  /** The earliest time on the first day */
  firstTime: string
  /** The latest time on the last day */
  lastTime: string | null
}

export function dueWindow(now: Date, maxDays: number | null): DueWindow {
  // From the next whole minute, as an end must be after now
  const start = toBonnInput(new Date(now.getTime() + 60_000))
  const latest = latestDue(now, maxDays)
  const end = latest ? toBonnInput(latest) : null
  return {
    firstDay: start.slice(0, 10),
    lastDay: end?.slice(0, 10) ?? null,
    firstTime: start.slice(11),
    lastTime: end?.slice(11) ?? null,
  }
}

/** Whether a lending can end on a day */
export function isDueDay(day: string, window: DueWindow): boolean {
  return (
    day >= window.firstDay && (window.lastDay === null || day <= window.lastDay)
  )
}

/** The earliest and latest time a lending can end on a day */
export function dueTimes(
  day: string,
  window: DueWindow,
): { min: string | null; max: string | null } {
  return {
    min: day === window.firstDay ? window.firstTime : null,
    max: day === window.lastDay ? window.lastTime : null,
  }
}

/** A time moved into what a day allows */
export function clampDueTime(
  day: string,
  time: string,
  window: DueWindow,
): string {
  const { min, max } = dueTimes(day, window)
  if (min && time < min) return min
  if (max && time > max) return max
  return time
}

/** Noon of a Bonn day, the moment the calendar uses for it */
export function noonOf(day: string): Date | undefined {
  return fromBonnInput(`${day}T12:00`) ?? undefined
}

/**
 * An existing end as the picker's start: unchanged when it can still be
 * chosen, else the earliest that can (an overdue lending, LEND-003)
 */
export function dueInWindow(
  due: Date,
  allowed: DueWindow,
): { day: string; time: string } {
  const [dueDay, dueTime] = toBonnInput(due).split("T")
  const day = isDueDay(dueDay, allowed) ? dueDay : allowed.firstDay
  return { day, time: clampDueTime(day, dueTime, allowed) }
}
