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

/** What the end of a new lending is set to at first: tomorrow, 18:00 */
export function defaultDueInput(now: Date): string {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  return `${toBonnInput(tomorrow).slice(0, 10)}T18:00`
}

/** A lending as everyone may see it: until when, and whether it's yours */
export type ItemLending = {
  dueAt: Date
  /** The person looking at the page borrowed it */
  mine: boolean
}

/** Whether a lending should be back by now */
export function isOverdue({ dueAt }: { dueAt: Date }, now: Date): boolean {
  return dueAt.getTime() < now.getTime()
}

export type DueCheck = { ok: true; dueAt: Date } | { ok: false; error: string }

/** The end a borrower entered, if it's a real moment still to come */
export function checkDue(value: string, now: Date): DueCheck {
  const dueAt = fromBonnInput(value)
  if (!dueAt) return { ok: false, error: "Bitte Datum und Uhrzeit angeben." }
  if (dueAt.getTime() <= now.getTime()) {
    return { ok: false, error: "Die Rückgabe muss in der Zukunft liegen." }
  }
  return { ok: true, dueAt }
}

/** What the item page says about a lending (LEND-001) */
export function lentNotice(lending: ItemLending, now: Date): string {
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
