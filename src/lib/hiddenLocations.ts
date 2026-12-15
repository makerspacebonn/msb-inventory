import type { Item, ItemGroupWithMembers } from "@/src/app/types"
import { AppError } from "./errors"

// Visitors who are not logged in may be kept from seeing where things are
// (PRIV-009). The server leaves the locations out of what it sends them

/** Opening a location, or anything that shows one, needs a login */
export function locationsNeedLogin() {
  return new AppError(
    "UNAUTHORIZED",
    "Wo Dinge liegen, siehst du nach dem Anmelden.",
  )
}

/** An item as a visitor sees it: everything but where it is */
export function withoutLocation<T extends Partial<Item>>(item: T): T {
  return {
    ...item,
    ...("locationId" in item && { locationId: null }),
    ...("parentLocationMarker" in item && { parentLocationMarker: null }),
    ...("locationName" in item && { locationName: null }),
    ...("locationPath" in item && { locationPath: null }),
    ...("locationChain" in item && { locationChain: [] }),
  }
}

/** Items as the viewer may see them */
export function itemsFor<T extends Partial<Item>>(
  seesLocations: boolean,
  items: T[],
): T[] {
  return seesLocations ? items : items.map(withoutLocation)
}

/** A group as the viewer may see it: its members without locations */
export function groupFor<T extends ItemGroupWithMembers>(
  seesLocations: boolean,
  group: T,
): T {
  return { ...group, members: itemsFor(seesLocations, group.members) }
}
