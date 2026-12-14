import { bonnDay } from "../bonnTime"
import { addDays, fromBonnInput } from "./bonnCalendar"
import { daysText } from "./texts"

/** How long an item may be lent out unless set otherwise (LEND-002) */
export const DEFAULT_LENDING_DAYS = 7

/** The time a chosen pickup day starts with (LEND-004) */
export const PICKUP_TIME = "10:00"
/** The time a chosen return day starts with: its end */
export const RETURN_TIME = "23:59"

export type DueCheck = { ok: true; dueAt: Date } | { ok: false; error: string }

export type LendingCheck =
  | { ok: true; startAt: Date; dueAt: Date }
  | { ok: false; error: string }

const fail = (error: string) => ({ ok: false, error }) as const

/** The last minute of the Bonn day some calendar days after now's */
function endOfBonnDay(now: Date, days: number): string {
  return `${addDays(bonnDay(now), days)}T${RETURN_TIME}`
}

/**
 * The latest end an item's maximum lending period allows (LEND-002): the
 * end of the last of its days, counted in Bonn calendar days
 */
export function latestDue(now: Date, maxDays: number | null): Date | null {
  return maxDays === null ? null : fromBonnInput(endOfBonnDay(now, maxDays))
}

/** Whether a moment comes after another */
function isAfter(moment: Date, other: Date): boolean {
  return moment.getTime() > other.getTime()
}

/** Whether an end lies past the latest one the item's period allows */
function isBeyondLatest(dueAt: Date, from: Date, maxDays: number): boolean {
  const latest = latestDue(from, maxDays)
  return latest !== null && isAfter(dueAt, latest)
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
  if (!dueAt) return fail("Bitte Datum und Uhrzeit angeben.")
  if (!isAfter(dueAt, now)) {
    return fail("Die Rückgabe muss in der Zukunft liegen.")
  }
  if (maxDays !== null && isBeyondLatest(dueAt, now, maxDays)) {
    return fail(
      `Dieses Item darf höchstens ${daysText(maxDays)} ausgeliehen werden.`,
    )
  }
  return { ok: true, dueAt }
}

/** A pickup entered for later: a real moment still to come */
function checkStart(
  value: string,
  now: Date,
): { ok: true; startAt: Date } | { ok: false; error: string } {
  const startAt = fromBonnInput(value)
  if (!startAt) return fail("Bitte Datum und Uhrzeit der Abholung angeben.")
  if (!isAfter(startAt, now)) {
    return fail("Die Abholung muss in der Zukunft liegen.")
  }
  return { ok: true, startAt }
}

/** Whether an end entered is a real moment no later than the start */
function endsByStart(due: string, startAt: Date): boolean {
  const dueAt = fromBonnInput(due)
  return dueAt !== null && !isAfter(dueAt, startAt)
}

/** A lending from a start until the end checked from there */
function lendingFrom(startAt: Date, due: DueCheck): LendingCheck {
  return due.ok ? { ok: true, startAt, dueAt: due.dueAt } : due
}

/**
 * A lending as entered (LEND-004): from now or from a start still to come,
 * until an end after it and within the item's maximum period from its start
 */
export function checkLending(
  { start, due }: { start: string | null; due: string },
  now: Date,
  maxDays: number | null,
): LendingCheck {
  if (start === null) return lendingFrom(now, checkDue(due, now, maxDays))
  const pickup = checkStart(start, now)
  if (!pickup.ok) return pickup
  if (endsByStart(due, pickup.startAt)) {
    return fail("Die Rückgabe muss nach der Abholung liegen.")
  }
  return lendingFrom(pickup.startAt, checkDue(due, pickup.startAt, maxDays))
}
