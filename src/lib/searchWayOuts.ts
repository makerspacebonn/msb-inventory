import {
  buildSearchQuery,
  type ParsedSearch,
  parseSearchQuery,
  type SearchFlag,
} from "./searchQuery"

// A search that finds nothing names its filters and offers a way out per
// filter, with the number of results it would give (UX-072). Pure; the
// counting happens on the server

/** One active filter, as the page names it */
export type ActiveFilter = {
  label: string
  /** The way out without it: "Ohne Schlagwort „E-Bike“" */
  wayOut: string
  queryWithout: string
}

/** A changed search that may find something */
export type WayOut = { label: string; query: string }

/** A way out with how many results it gives */
export type CountedWayOut = WayOut & { count: number }

const FLAG_LABELS: Record<SearchFlag, string> = {
  withoutLocation: "Ohne Ort",
  missing: "Vermisst",
  usedUp: "Leer",
  withoutPhoto: "Ohne Bild",
  consumable: "Verbrauchsmaterial",
}

const LIST_LABELS = {
  categories: "Kategorie",
  tags: "Schlagwort",
  properties: "Eigenschaft",
} as const

/** The search's filters in the order they are shown, each removable */
export function activeFilters(query: string): ActiveFilter[] {
  const parsed = parseSearchQuery(query)
  const without = (changes: Partial<ParsedSearch>) =>
    buildSearchQuery({ ...parsed, ...changes })
  const flags = (Object.keys(FLAG_LABELS) as SearchFlag[])
    .filter((flag) => parsed[flag])
    .map((flag) => ({
      label: FLAG_LABELS[flag],
      wayOut: `Ohne Filter „${FLAG_LABELS[flag]}“`,
      queryWithout: without({ [flag]: false }),
    }))
  const lists = (
    Object.keys(LIST_LABELS) as (keyof typeof LIST_LABELS)[]
  ).flatMap((list) =>
    parsed[list].map((value) => ({
      label: `${LIST_LABELS[list]} „${value}“`,
      wayOut: `Ohne ${LIST_LABELS[list]} „${value}“`,
      queryWithout: without({
        [list]: parsed[list].filter((other) => other !== value),
      }),
    })),
  )
  return [...flags, ...lists]
}

/**
 * The ways out of an empty search: without each filter, and the text
 * alone. None without filters: then only other words help
 */
export function wayOuts(query: string): WayOut[] {
  const filters = activeFilters(query)
  if (filters.length === 0) return []
  const text = parseSearchQuery(query).text
  const each = filters
    .filter(({ queryWithout }) => queryWithout !== "")
    .map(({ wayOut, queryWithout }) => ({ label: wayOut, query: queryWithout }))
  const textOnly =
    text && filters.length > 1
      ? [{ label: `Nur nach „${text}“ suchen`, query: text }]
      : []
  return [...each, ...textOnly]
}
