// What a location holds, under its name (UX-075)

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

/** "10 Unterorte · 7 Items", leaving out what it has none of; "Noch leer" */
export function locationSummary(sublocations: number, items: number): string {
  const parts = [
    sublocations > 0 && counted(sublocations, "Unterort", "Unterorte"),
    items > 0 && counted(items, "Item", "Items"),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(" · ") : "Noch leer"
}
