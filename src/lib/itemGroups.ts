import type { ItemGroupKind } from "@/src/app/types"

export const GROUP_KIND_LABEL: Record<ItemGroupKind, string> = {
  set: "Set",
  system: "System",
}

export const GROUP_KIND_HINT: Record<ItemGroupKind, string> = {
  set: "Gehört zusammen und wird zusammen aufbewahrt",
  system: "Teile, die zueinander passen, aber an verschiedenen Orten liegen",
}

type Placed = { id: number; locationId: number | null }

export type SetPlacement = {
  /** Where most of the set is; null when no place has more than the others */
  usualLocationId: number | null
  /** Members stored somewhere else than most of the set */
  strayIds: Set<number>
  /** The members are spread over places with no usual one */
  scattered: boolean
}

/**
 * Where a set's members are stored (UX-039). A member without a location
 * counts as being somewhere else too
 */
export function setPlacement(members: Placed[]): SetPlacement {
  const counts = new Map<number | null, number>()
  for (const { locationId } of members) {
    counts.set(locationId, (counts.get(locationId) ?? 0) + 1)
  }
  const [first, second] = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const usual =
    first && first[0] !== null && (!second || first[1] > second[1])
      ? first[0]
      : null
  if (usual === null) {
    return {
      usualLocationId: null,
      strayIds: new Set(),
      scattered: counts.size > 1,
    }
  }
  return {
    usualLocationId: usual,
    strayIds: new Set(
      members.filter((m) => m.locationId !== usual).map(({ id }) => id),
    ),
    scattered: false,
  }
}

type Member = Placed & { name: string; locationName?: string | null }

/**
 * One line on what else is in a group, seen from one item's page (UX-052):
 * where a single other part is, or how many there are and, for a set, how
 * many are kept elsewhere
 */
export function groupSummary(
  group: { kind: ItemGroupKind; members: Member[] },
  item: Placed,
): string {
  const others = group.members.filter(({ id }) => id !== item.id)
  if (others.length === 0) return "Noch keine anderen Items."
  if (others.length === 1) {
    const [other] = others
    if (other.locationId === null) return `${other.name} hat keinen Ort.`
    if (other.locationId === item.locationId) {
      return `${other.name} liegt am selben Ort.`
    }
    return `${other.name} liegt in ${other.locationName ?? "einem anderen Ort"}.`
  }
  const count = `${others.length} weitere Items`
  if (group.kind === "system") return `${count}.`
  const placement = setPlacement(group.members)
  if (placement.strayIds.has(item.id)) {
    return `${count}; dieses liegt woanders als der Rest.`
  }
  // This item isn't one of the strays, so they are all among the others
  return `${count}, ${whereSetIs(placement)}.`
}

/** Where a set's parts are, in a few words (UX-052, UX-053) */
export function whereSetIs({
  strayIds,
  scattered,
}: Pick<SetPlacement, "strayIds" | "scattered">): string {
  if (scattered) return "an verschiedenen Orten"
  if (strayIds.size === 0) return "alle am selben Ort"
  return `${strayIds.size} davon woanders`
}
