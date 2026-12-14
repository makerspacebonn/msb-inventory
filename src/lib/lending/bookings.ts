import { bonnDay } from "../bonnTime"
import { addDays } from "./bonnCalendar"

/** Why a lending can't be had for a time (LEND-004) */
export const TAKEN = "In dieser Zeit ist es schon ausgeliehen."

/** When an item is taken by a lending that hasn't ended (LEND-004) */
export type Booking = { startedAt: Date; dueAt: Date }

/** A time someone wants to lend an item for */
type Wanted = { startAt: Date; dueAt: Date }

/** Until when a booking keeps the item: its end, or now while it's overdue */
function busyUntil(booking: Booking, now: Date): number {
  const due = booking.dueAt.getTime()
  const started = booking.startedAt.getTime() <= now.getTime()
  return started && due <= now.getTime() ? now.getTime() + 1 : due
}

/** Whether a booking keeps the item for some of a wanted time */
function meets(booking: Booking, wanted: Wanted, now: Date): boolean {
  return (
    booking.startedAt.getTime() < wanted.dueAt.getTime() &&
    busyUntil(booking, now) > wanted.startAt.getTime()
  )
}

/** Whether a wanted lending meets one already booked */
export function overlaps(
  bookings: Booking[],
  wanted: Wanted,
  now: Date,
): boolean {
  return bookings.some((booking) => meets(booking, wanted, now))
}

/** Where the next booking after a moment starts: a lending from then ends by it */
export function nextBooking(bookings: Booking[], from: Date): Date | null {
  const later = bookings
    .map((booking) => booking.startedAt.getTime())
    .filter((start) => start > from.getTime())
  return later.length > 0 ? new Date(Math.min(...later)) : null
}

/** The Bonn days strictly between a first and a last one */
function daysBetween(first: string, last: string): string[] {
  const days: string[] = []
  for (let day = addDays(first, 1); day < last; day = addDays(day, 1)) {
    days.push(day)
  }
  return days
}

/** The Bonn days a booking keeps whole: those between its first and last */
export function busyDays(bookings: Booking[], now: Date): string[] {
  const days = bookings.flatMap((booking) =>
    daysBetween(
      bonnDay(booking.startedAt),
      bonnDay(new Date(busyUntil(booking, now))),
    ),
  )
  return [...new Set(days)].sort()
}

/** An item as a lending of several sees it (LEND-006) */
export type LendingCandidate = {
  id: number
  name: string
  lendable: boolean
  maxLendingDays: number | null
  bookings: Booking[]
}

/** The shortest of the limits there are; null when none has one */
function shortestLimit(limits: (number | null)[]): number | null {
  const known = limits.filter((days): days is number => days !== null)
  return known.length > 0 ? Math.min(...known) : null
}

/**
 * What items lent together allow (LEND-006): the shortest maximum period
 * of them, and every time any of them is booked
 */
export function together(items: LendingCandidate[]): {
  maxLendingDays: number | null
  bookings: Booking[]
} {
  return {
    maxLendingDays: shortestLimit(
      items.map(({ maxLendingDays }) => maxLendingDays),
    ),
    bookings: items.flatMap(({ bookings }) => bookings),
  }
}

/** The items that are taken for a wanted time, by name */
export function blockedBy(
  items: LendingCandidate[],
  wanted: Wanted,
  now: Date,
): string[] {
  return items
    .filter(({ bookings }) => overlaps(bookings, wanted, now))
    .map(({ name }) => name)
}
