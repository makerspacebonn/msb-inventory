import type { Booking } from "./bookings"
import type { Borrower } from "./borrower"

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
 * Whether the person looking borrowed it themselves. A visitor has no
 * account, and neither has an external borrower (LEND-005): that's no match
 */
export const isOwnLending = (
  borrowerId: string | null,
  viewerId: string | null,
): boolean => borrowerId !== null && borrowerId === viewerId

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
