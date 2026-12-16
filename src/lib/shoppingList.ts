import type { ChangelogEntry, ItemLink } from "@/src/app/types"
import { linkHost, linkKind } from "./itemLinks"

// The shopping list (STOCK-002): used-up consumables, split into what is
// still to get and what someone has ordered, with where they were bought

/** A shop an item was bought at: its address and its name, "reichelt.de" */
export type Shop = { url: string; name: string }

/** The item's links of the kind "Bezugsquelle" that lead to a web page */
export function shopsOf(links: ItemLink[] | null): Shop[] {
  return (links ?? []).flatMap((link) => {
    const name = linkHost(link.url)
    return linkKind(link) === "shop" && name ? [{ url: link.url, name }] : []
  })
}

/** The list's two parts, each in the order it came in */
export function shoppingParts<T extends { orderedSince: Date | null }>(
  items: T[],
): { toGet: T[]; ordered: T[] } {
  return {
    toGet: items.filter((item) => item.orderedSince === null),
    ordered: items.filter((item) => item.orderedSince !== null),
  }
}

/** What taking back a refill writes: the item's state before it */
export type RefillUndone = {
  usedUpSince: Date
  orderedSince: Date | null
  orderedBy: string | null
  reorderNote: string | null
}

const dateIn = (value: unknown): Date | null =>
  typeof value === "string" ? new Date(value) : null

const textIn = (value: unknown): string | null =>
  typeof value === "string" ? value : null

/**
 * Taking back "Aufgefüllt" from the shopping list: allowed only while the
 * refill is the item's last change and the same person made it. Members may
 * not undo changes in general, so this is the one they can (STOCK-002)
 */
export function refillUndone(
  last:
    | Pick<ChangelogEntry, "userId" | "beforeValues" | "afterValues">
    | undefined,
  userId: string,
): RefillUndone | null {
  if (!last || last.userId !== userId) return null
  const usedUpSince = dateIn(last.beforeValues?.usedUpSince)
  if (!usedUpSince || last.afterValues?.usedUpSince !== null) return null
  return {
    usedUpSince,
    orderedSince: dateIn(last.beforeValues?.orderedSince),
    orderedBy: textIn(last.beforeValues?.orderedBy),
    reorderNote: textIn(last.beforeValues?.reorderNote),
  }
}
