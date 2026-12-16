import { bonnDay } from "./bonnTime"
import { isAnnounced, isOverdue } from "./lending"

/** How many lendings need a lending admin's eye, without who has them (UX-058) */
export type LendingCounts = { overdue: number; dueToday: number }

/**
 * Counts the open lendings that are overdue, and those under way that are
 * due later on the same Bonn day; announced ones don't count yet
 */
export function lendingCounts(
  lendings: { startedAt: Date; dueAt: Date }[],
  now: Date,
): LendingCounts {
  const today = bonnDay(now)
  const underWay = lendings.filter((lending) => !isAnnounced(lending, now))
  return {
    overdue: underWay.filter((lending) => isOverdue(lending, now)).length,
    dueToday: underWay.filter(
      (lending) => !isOverdue(lending, now) && bonnDay(lending.dueAt) === today,
    ).length,
  }
}

/** What an item still lacks, for a small job on the home page */
export type HelpReason = "photo" | "location"

/** The first thing an item lacks: a photo before a location */
export function helpReason(item: {
  imagePath: string | null
  locationId: number | null
}): HelpReason {
  return item.imagePath === null ? "photo" : "location"
}

/**
 * The cookie that hides "Kurz mithelfen" on this device for a week. A
 * cookie, so the server leaves the section out instead of showing it
 * until the page script runs
 */
export const HELP_HIDDEN_COOKIE = "msb-home-help-hidden"
