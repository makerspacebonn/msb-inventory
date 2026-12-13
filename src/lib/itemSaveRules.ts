import type { Item } from "@/src/app/types"

type Saved = Pick<Item, "locationId" | "missingSince" | "usedUpSince">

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
    ruled.usedUpSince = null
  }
  return ruled
}
