import { fromBonnInput, toBonnInput } from "./bonnCalendar"
import { type Booking, busyDays } from "./bookings"
import { latestDue } from "./dueChecks"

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

/** The earlier of two limits; null only when there is neither */
function earlierOf(a: Date | null, b: Date | null): Date | null {
  if (a && b) return a < b ? a : b
  return a ?? b
}

/** The next whole minute after a moment: an end must be after its start */
function nextMinute(moment: Date): Date {
  return new Date(moment.getTime() + 60_000)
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
  const start = toBonnInput(nextMinute(from))
  const latest = earlierOf(latestDue(from, maxDays), until)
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
  // "YYYY-MM-DDTHH:MM": the day before the T, the time after it
  const dueInput = toBonnInput(due)
  const dueDay = dueInput.slice(0, 10)
  const dueTime = dueInput.slice(11)
  const day = isDueDay(dueDay, allowed) ? dueDay : allowed.firstDay
  return { day, time: clampDueTime(day, dueTime, allowed) }
}
