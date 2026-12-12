/** What can be done from an item's action bar (UX-044, UX-047) */
export type BarAction =
  | "found"
  | "elsewhere"
  | "refilled"
  | "reorder"
  | "notHere"
  | "edit"

/** How a button looks: the main one, a plain one, or an icon only */
export type BarLook = "primary" | "outline" | "icon"

export type BarButton = { action: BarAction; look: BarLook }

/**
 * The buttons of the action bar, the "Mehr" menu left aside. A report takes
 * the place of the usual actions with what resolves it; a missing item
 * comes first, since it can't be refilled where it isn't
 */
export function barButtons(item: {
  missing: boolean
  usedUp: boolean
  consumable: boolean
  hasLocation: boolean
}): BarButton[] {
  if (item.missing) {
    return [
      { action: "found", look: "primary" },
      { action: "elsewhere", look: "outline" },
    ]
  }
  if (item.usedUp) {
    return [
      { action: "refilled", look: "primary" },
      { action: "edit", look: "icon" },
    ]
  }
  // Without a location there is no place where it could be missing
  const notHere: BarButton[] = item.hasLocation
    ? [{ action: "notHere", look: "outline" }]
    : []
  if (item.consumable) {
    return [
      { action: "reorder", look: "primary" },
      ...notHere,
      { action: "edit", look: "icon" },
    ]
  }
  return [...notHere, { action: "edit", look: "primary" }]
}
