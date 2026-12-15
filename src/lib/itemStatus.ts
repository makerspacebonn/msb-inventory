import type { Item } from "@/src/app/types"

/** What a status label says about an item (UX-072) */
export type ItemStatus = "missing" | "usedUp" | "noPlace"

/**
 * The labels an item gets. "Kein Ort" only where the viewer sees places;
 * visitors who don't see them get no location either
 */
export function itemStatuses(
  item: Pick<Item, "missingSince" | "usedUpSince" | "locationId">,
  seesLocations: boolean,
): ItemStatus[] {
  return [
    ...(item.missingSince ? (["missing"] as const) : []),
    ...(item.usedUpSince ? (["usedUp"] as const) : []),
    ...(seesLocations && item.locationId === null
      ? (["noPlace"] as const)
      : []),
  ]
}
