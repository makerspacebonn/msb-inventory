import type { Item } from "@/src/app/types"

type Saved = Pick<Item, "locationId" | "missingSince" | "usedUpSince">

/**
 * A consumable that isn't used up needs no order (STOCK-002), nor a note
 * what to reorder (STOCK-003)
 */
export const NOT_NEEDED = {
  usedUpSince: null,
  orderedSince: null,
  orderedBy: null,
  reorderNote: null,
} as const

/**
 * What saving an item changes beyond what was entered: a new location
 * answers where a missing item is, and only consumables can be used up
 */
export function withSaveRules<T extends Partial<Item>>(
  item: T,
  before: Saved | undefined,
): T {
  const ruled = { ...item }
  if (
    before?.missingSince &&
    item.locationId &&
    item.locationId !== before.locationId
  ) {
    ruled.missingSince = null
  }
  if (item.consumable === false && before?.usedUpSince) {
    Object.assign(ruled, NOT_NEEDED)
  }
  return ruled
}
