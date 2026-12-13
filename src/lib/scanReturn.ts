// Giving items back by scanning their labels (LEND-011): what a scan means.
// Pure; the page src/routes/return.tsx shows it

import { isAnnounced } from "./lending"

/**
 * The item a label points to: its QR code holds the item page's address,
 * …/i/<id>. Any host, so labels printed under an older address still work
 */
export function itemIdOf(scanned: string): number | null {
  let path: string
  try {
    path = new URL(scanned.trim()).pathname
  } catch {
    return null
  }
  const match = /^\/i\/(\d{1,9})\/?$/.exec(path)
  return match ? Number(match[1]) : null
}

type Mine = { item: { id: number; name: string }; startedAt: Date }

export type ScanOutcome<T extends Mine = Mine> =
  /** One of the lent items: added to what comes back */
  | { kind: "collected"; lending: T }
  /** Scanned before; the camera sees a label many times */
  | { kind: "again" }
  /** Theirs, but announced and not started yet: nothing to give back */
  | { kind: "announced"; name: string }
  /** None of the lendings has it: someone else's, or not lent at all */
  | { kind: "notMine"; itemId: number }
  /** A QR code, but no item label of the inventory */
  | { kind: "noLabel" }

/**
 * What scanning `text` means, given the lendings that may end (a member's
 * own, or all for a lending admin) and the items collected so far
 */
export function scanOutcome<T extends Mine>(
  text: string,
  mine: T[],
  collected: number[],
  now: Date,
): ScanOutcome<T> {
  const itemId = itemIdOf(text)
  if (itemId === null) return { kind: "noLabel" }
  if (collected.includes(itemId)) return { kind: "again" }
  const lending = mine.find(({ item }) => item.id === itemId)
  if (!lending) return { kind: "notMine", itemId }
  return isAnnounced(lending, now)
    ? { kind: "announced", name: lending.item.name }
    : { kind: "collected", lending }
}
