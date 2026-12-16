import type { ParsedSearch, SearchFlag } from "./searchQuery"

// What a search can be narrowed by (UX-073): the tags and categories of its
// results with how many results each keeps, and how many results each
// on/off filter keeps. Pure; the page shows them

export type Facet = { value: string; count: number }

export type SearchFacets = {
  tags: Facet[]
  categories: Facet[]
  flags: Record<SearchFlag, number>
}

type FacetItem = {
  tags: string[] | null
  category: string | null
  locationId: number | null
  imagePath: string | null
  missingSince: Date | null
  usedUpSince: Date | null
  consumable: boolean
}

/** Up to this many results, the list is short enough to look through */
export const FEW_RESULTS = 6
/** Suggestions in the row; the rest are behind "Mehr…" */
export const MAX_SUGGESTIONS = 10

/**
 * The facets of a result list. Leaves out what is already a filter or a
 * searched word (or one of its other names), and what every result has:
 * choosing it wouldn't narrow anything
 */
export function searchFacets(
  results: FacetItem[],
  search: Pick<ParsedSearch, "text" | "tags" | "categories">,
  otherNames: string[] = [],
): SearchFacets {
  const searched = new Set(
    [...search.text.split(/\s+/), ...otherNames].map(lower),
  )
  const narrows = (facet: Facet) => facet.count < results.length
  return {
    tags: countValues(
      results.map((result) => result.tags ?? []),
      new Set([...search.tags.map(lower), ...searched]),
    ).filter(narrows),
    categories: countValues(
      results.map((result) => (result.category ? [result.category] : [])),
      new Set(search.categories.map(lower)),
    ).filter(narrows),
    flags: {
      withoutLocation: results.filter((r) => r.locationId === null).length,
      missing: results.filter((r) => r.missingSince).length,
      usedUp: results.filter((r) => r.usedUpSince).length,
      withoutPhoto: results.filter((r) => !r.imagePath).length,
      consumable: results.filter((r) => r.consumable).length,
    },
  }
}

/**
 * The tags offered in the row: only for more than a few results, and only
 * those that keep at least two
 */
export function suggestedTags(facets: SearchFacets, resultCount: number) {
  if (resultCount <= FEW_RESULTS) return []
  return facets.tags.filter(({ count }) => count >= 2).slice(0, MAX_SUGGESTIONS)
}

/** Facets whose value contains the typed text, any case */
export function matchingFacets(facets: Facet[], typed: string): Facet[] {
  const part = lower(typed.trim())
  return part
    ? facets.filter(({ value }) => lower(value).includes(part))
    : facets
}

const lower = (text: string) => text.toLowerCase()

/** How many items have each value (once per item, any case), most first */
function countValues(perItem: string[][], left: Set<string>): Facet[] {
  const counts = new Map<string, Facet>()
  for (const values of perItem) {
    for (const [key, value] of new Map(values.map((v) => [lower(v), v]))) {
      if (left.has(key)) continue
      const facet = counts.get(key)
      if (facet) facet.count++
      else counts.set(key, { value, count: 1 })
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value, "de"),
  )
}
