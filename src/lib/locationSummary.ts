// What a location holds, under its name (UX-075)

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

/** "10 Unterorte", "7 Items", leaving out what it has none of */
function contents(sublocations: number, items: number): string[] {
  return [
    sublocations > 0 ? counted(sublocations, "Unterort", "Unterorte") : null,
    items > 0 ? counted(items, "Item", "Items") : null,
  ].filter((part) => part !== null)
}

/** "10 Unterorte · 7 Items"; "Noch leer" */
export function locationSummary(sublocations: number, items: number): string {
  const parts = contents(sublocations, items)
  return parts.length > 0 ? parts.join(" · ") : "Noch leer"
}

/** Why a location can't be deleted yet, or null when it can (UX-076) */
export function whyNotDeletable(
  sublocations: number,
  items: number,
): string | null {
  const parts = contents(sublocations, items)
  return parts.length > 0
    ? `Geht erst, wenn er leer ist: ${parts.join(", ")}`
    : null
}
