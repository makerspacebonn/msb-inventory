// Lists of places and items in the order people expect: "Box 9" before
// "Box 10", ignoring case and accents (UX-078)

const collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" })

/** A sorted copy, by `name` */
export function byName<T extends { name: string }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => collator.compare(a.name, b.name))
}
