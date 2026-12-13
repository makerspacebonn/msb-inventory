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

/** How long an item may be lent out unless set otherwise (LEND-002) */
export const DEFAULT_LENDING_DAYS = 7

/** The last minute of the Bonn day some calendar days after now's */
function endOfBonnDay(now: Date, days: number): string {
  return `${addDays(bonnDayOf(now), days)}T${RETURN_TIME}`
}

/** The Bonn day of a moment, "2026-12-14" */
export function bonnDayOf(moment: Date): string {
  return toBonnInput(moment).slice(0, 10)
}

/** "2026-12-17" three days after "2026-12-14" */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** The time a chosen pickup day starts with (LEND-004) */
export const PICKUP_TIME = "10:00"
/** The time a chosen return day starts with: its end */
export const RETURN_TIME = "23:59"

/**
 * Who has a lent item, for lending admins only (LEND-003): a member, or an
 * external party without an account (LEND-005)
 */
export type Borrower =
  | { kind: "member"; name: string | null; email: string | null }
  | { kind: "external"; name: string; contact: string }

/** A lending's borrower from its stored fields */
export function borrowerOf(row: {
  userName: string | null
  userEmail: string | null
  externalName: string | null
  externalContact: string | null
}): Borrower {
  return row.externalName !== null && row.externalContact !== null
    ? { kind: "external", name: row.externalName, contact: row.externalContact }
    : { kind: "member", name: row.userName, email: row.userEmail }
}

/** A lending as everyone may see it: when, and whether it's yours */
export type ItemLending = {
  id: number
  startedAt: Date
  dueAt: Date
  /** The person looking at the page borrowed it */
  mine: boolean
  /** Who has it; only for those who may manage lendings, else null */
  borrower: Borrower | null
}

/**
 * An item's lendings that haven't ended (LEND-004): the one under way, if
 * any, and those announced, earliest first
 */
export type ItemLendings = {
  current: ItemLending | null
  announced: ItemLending[]
}

/** The times an item's lendings take it, for choosing a free one */
export function bookingsOf({ current, announced }: ItemLendings): Booking[] {
  return [...(current ? [current] : []), ...announced].map(
    ({ startedAt, dueAt }) => ({ startedAt, dueAt }),
  )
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

export type LendingCheck =
  | { ok: true; startAt: Date; dueAt: Date }
  | { ok: false; error: string }

/**
 * A lending as entered (LEND-004): from now or from a start still to come,
 * until an end after it and within the item's maximum period from its start
 */
export function checkLending(
  { start, due }: { start: string | null; due: string },
  now: Date,
  maxDays: number | null,
): LendingCheck {
  if (start === null) {
    const check = checkDue(due, now, maxDays)
    return check.ok ? { ok: true, startAt: now, dueAt: check.dueAt } : check
  }
  const startAt = fromBonnInput(start)
  if (!startAt) {
    return { ok: false, error: "Bitte Datum und Uhrzeit der Abholung angeben." }
  }
  if (startAt.getTime() <= now.getTime()) {
    return { ok: false, error: "Die Abholung muss in der Zukunft liegen." }
  }
  const dueAt = fromBonnInput(due)
  if (dueAt && dueAt.getTime() <= startAt.getTime()) {
    return { ok: false, error: "Die Rückgabe muss nach der Abholung liegen." }
  }
  const check = checkDue(due, startAt, maxDays)
  return check.ok ? { ok: true, startAt, dueAt: check.dueAt } : check
}

/** Why a lending can't be had for a time (LEND-004) */
export const TAKEN = "In dieser Zeit ist es schon ausgeliehen."

/** When an item is taken by a lending that hasn't ended (LEND-004) */
export type Booking = { startedAt: Date; dueAt: Date }

/** Until when a booking keeps the item: its end, or now while it's overdue */
function busyUntil(booking: Booking, now: Date): number {
  const due = booking.dueAt.getTime()
  const started = booking.startedAt.getTime() <= now.getTime()
  return started && due <= now.getTime() ? now.getTime() + 1 : due
}

/** Whether a wanted lending meets one already booked */
export function overlaps(
  bookings: Booking[],
  wanted: { startAt: Date; dueAt: Date },
  now: Date,
): boolean {
  return bookings.some(
    (booking) =>
      booking.startedAt.getTime() < wanted.dueAt.getTime() &&
      busyUntil(booking, now) > wanted.startAt.getTime(),
  )
}

/** Where the next booking after a moment starts: a lending from then ends by it */
export function nextBooking(bookings: Booking[], from: Date): Date | null {
  const later = bookings
    .map((booking) => booking.startedAt.getTime())
    .filter((start) => start > from.getTime())
  return later.length > 0 ? new Date(Math.min(...later)) : null
}

/** The Bonn days a booking keeps whole: those between its first and last */
export function busyDays(bookings: Booking[], now: Date): string[] {
  const days = new Set<string>()
  for (const booking of bookings) {
    const first = bonnDayOf(booking.startedAt)
    const last = bonnDayOf(new Date(busyUntil(booking, now)))
    for (let day = addDays(first, 1); day < last; day = addDays(day, 1)) {
      days.add(day)
    }
  }
  return [...days].sort()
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

/** Whether a lending is announced, still to start (LEND-004) */
export function isAnnounced(
  { startedAt }: { startedAt: Date },
  now: Date,
): boolean {
  return startedAt.getTime() > now.getTime()
}

/** Lendings under way first, due first; then those announced, soonest first */
export function byUrgency<T extends { startedAt: Date; dueAt: Date }>(
  lendings: T[],
  now: Date,
): T[] {
  const key = (lending: T) =>
    isAnnounced(lending, now)
      ? [1, lending.startedAt.getTime()]
      : [0, lending.dueAt.getTime()]
  return [...lendings].sort((a, b) => {
    const [ka, kb] = [key(a), key(b)]
    return ka[0] - kb[0] || ka[1] - kb[1]
  })
}

/** When a lending ends, or for one announced when it is, in overviews */
export function lendingLine(
  lending: { startedAt: Date; dueAt: Date },
  now: Date,
): string {
  return isAnnounced(lending, now)
    ? `Angekündigt: ${periodText(lending.startedAt, lending.dueAt)}`
    : dueLine(lending.dueAt, now)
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
  /** Days in between that others have booked whole (LEND-004) */
  busyDays?: string[]
}

/**
 * From a moment (now, or a lending's start) until the latest end the item
 * allows, and no later than the next booking starts
 */
export function dueWindow(
  from: Date,
  maxDays: number | null,
  until: Date | null = null,
): DueWindow {
  // From the next whole minute, as an end must be after its start
  const start = toBonnInput(new Date(from.getTime() + 60_000))
  const limit = latestDue(from, maxDays)
  const latest =
    limit && until ? (limit < until ? limit : until) : (limit ?? until)
  const end = latest ? toBonnInput(latest) : null
  return {
    firstDay: start.slice(0, 10),
    lastDay: end?.slice(0, 10) ?? null,
    firstTime: start.slice(11),
    lastTime: end?.slice(11) ?? null,
  }
}

/** Whether a lending can end (or start) on a day */
export function isDueDay(day: string, window: DueWindow): boolean {
  return (
    day >= window.firstDay &&
    (window.lastDay === null || day <= window.lastDay) &&
    !window.busyDays?.includes(day)
  )
}

/** The days a lending can start on later: from now, not those booked whole */
export function startWindow(now: Date, bookings: Booking[]): DueWindow {
  return { ...dueWindow(now, null), busyDays: busyDays(bookings, now) }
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

/** "20.12.2026, 10:00 bis 22.12.2026, 18:00 Uhr" */
export function periodText(startedAt: Date, dueAt: Date): string {
  return `${formatMoment(startedAt)} bis ${formatMoment(dueAt)} Uhr`
}

/**
 * A link for how to reach an external party (LEND-005): mail to an
 * address, call a number; null for anything else, shown as text
 */
export function contactHref(contact: string): string | null {
  const text = contact.trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`
  if (/^\+?[\d\s/()-]{6,}$/.test(text)) {
    return `tel:${text.replace(/[^\d+]/g, "")}`
  }
  return null
}

/** An item as a lending of several sees it (LEND-006) */
export type LendingCandidate = {
  id: number
  name: string
  lendable: boolean
  maxLendingDays: number | null
  bookings: Booking[]
}

/**
 * What items lent together allow (LEND-006): the shortest maximum period
 * of them, and every time any of them is booked
 */
export function together(items: LendingCandidate[]): {
  maxLendingDays: number | null
  bookings: Booking[]
} {
  const limits = items
    .map(({ maxLendingDays }) => maxLendingDays)
    .filter((days): days is number => days !== null)
  return {
    maxLendingDays: limits.length > 0 ? Math.min(...limits) : null,
    bookings: items.flatMap(({ bookings }) => bookings),
  }
}

/** The items that are taken for a wanted time, by name */
export function blockedBy(
  items: LendingCandidate[],
  wanted: { startAt: Date; dueAt: Date },
  now: Date,
): string[] {
  return items
    .filter(({ bookings }) => overlaps(bookings, wanted, now))
    .map(({ name }) => name)
}

/** "Für diese Zeit schon ausgeliehen: Beamer, Leinwand." */
export function blockedText(names: string[]): string {
  return `Für diese Zeit schon ausgeliehen: ${names.join(", ")}.`
}

/**
 * Lendings in their order, those lent together (LEND-006) in one group
 * where the first of them is; one alone is a group of its own
 */
export function groupTogether<T extends { together: string | null }>(
  lendings: T[],
): T[][] {
  const groups: T[][] = []
  const byKey = new Map<string, T[]>()
  for (const lending of lendings) {
    const known = lending.together && byKey.get(lending.together)
    if (known) {
      known.push(lending)
      continue
    }
    const group = [lending]
    groups.push(group)
    if (lending.together) byKey.set(lending.together, group)
  }
  return groups
}

/** Who has it, by name: "Anna (extern)" for an external party (LEND-005) */
export function borrowerName(borrower: Borrower): string {
  switch (borrower.kind) {
    case "external":
      return `${borrower.name} (extern)`
    case "member":
      return borrower.name || "einem Konto ohne Namen"
    default:
      return borrower satisfies never
  }
}

/** Where a borrower reads email, if they gave one (LEND-007) */
export function emailOf(borrower: Borrower): string | null {
  switch (borrower.kind) {
    case "member":
      return borrower.email
    case "external":
      return contactHref(borrower.contact)?.startsWith("mailto:")
        ? borrower.contact.trim()
        : null
    default:
      return borrower satisfies never
  }
}
