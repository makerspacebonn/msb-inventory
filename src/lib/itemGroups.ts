import type { ItemGroupKind } from "@/src/app/types"

export const GROUP_KIND_LABEL: Record<ItemGroupKind, string> = {
  set: "Set",
  system: "System",
}

// A set is about using and lending its parts together, not about keeping
// them in one place (UX-055)
export const GROUP_KIND_HINT: Record<ItemGroupKind, string> = {
  set: "Teile, die zusammen benutzt und verliehen werden",
  system: "Teile, die zueinander passen, aber einzeln benutzt werden",
}

type Placed = { id: number; locationId: number | null }
type Member = Placed & { name: string; locationName?: string | null }

/**
 * One line on what else is in a group, seen from one item's page (UX-052):
 * where a single other part is, or how many there are. Places are
 * information, never a problem (UX-055)
 */
export function groupSummary(
  group: { members: Member[] },
  item: Placed,
): string {
  const others = group.members.filter(({ id }) => id !== item.id)
  if (others.length === 0) return "Noch keine anderen Items."
  const [other, ...more] = others
  if (other && more.length === 0) {
    if (other.locationId === null) return `${other.name} hat keinen Ort.`
    if (other.locationId === item.locationId) {
      return `${other.name} liegt am selben Ort.`
    }
    return `${other.name} liegt in ${other.locationName ?? "einem anderen Ort"}.`
  }
  const count = `${others.length} weitere Items`
  const together =
    item.locationId !== null &&
    others.every(({ locationId }) => locationId === item.locationId)
  return together ? `${count}, alle am selben Ort.` : `${count}.`
}
