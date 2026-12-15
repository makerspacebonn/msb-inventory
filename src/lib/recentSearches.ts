import z from "zod/v4"

// The last searches on this device, shown in the empty search on a phone
// (UX-071). Only for logged-in members: a shared workshop tablet shouldn't
// show the next visitor what the last one looked for

export const RECENT_SEARCHES_KEY = "msb-inventory:recent-searches"
export const MAX_RECENT_SEARCHES = 5

const storedSchema = z.array(z.string())

/** The stored list, or none when it's missing or broken */
export function parseRecentSearches(stored: string | null): string[] {
  if (!stored) return []
  try {
    const parsed = storedSchema.safeParse(JSON.parse(stored))
    return parsed.success ? parsed.data.slice(0, MAX_RECENT_SEARCHES) : []
  } catch {
    return []
  }
}

/** The list with a search in front, once (ignoring case), at most five */
export function withRecentSearch(list: string[], search: string): string[] {
  const query = search.trim()
  if (!query) return list
  const key = query.toLowerCase()
  return [query, ...list.filter((entry) => entry.toLowerCase() !== key)].slice(
    0,
    MAX_RECENT_SEARCHES,
  )
}

/** The list without one search */
export function withoutRecentSearch(list: string[], search: string): string[] {
  return list.filter((entry) => entry !== search)
}
