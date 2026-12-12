// Search queries can contain category and tag filters next to free text:
//   cat:"Elektrowerkzeug" tag:Akku bosch   or   cat:Elektro*
// A `*` matches any characters; matching ignores case.
// `ohne:ort` finds only items without a location, `ist:vermisst` only items
// reported missing, `ist:leer` only items reported used up.

export type ParsedSearch = {
  /** The free search text, with all filters removed */
  text: string
  /** Category names or patterns; an item matches if it is in any of them */
  categories: string[]
  /** Tag names or patterns; an item matches only if it has all of them */
  tags: string[]
  /** Only items without a location */
  withoutLocation: boolean
  /** Only items reported as not being at their location */
  missing: boolean
  /** Only items reported as used up */
  usedUp: boolean
}

/** The filters that are either on or off */
export type SearchFlag = "withoutLocation" | "missing" | "usedUp"

// A filter must start a word, so e.g. "bobcat:x" stays plain text
const FILTER_TERM = /(?<!\S)(cat|tag):(?:"([^"]*)"|(\S+))/gi
const FLAG_TERMS: Record<SearchFlag, string> = {
  withoutLocation: "ohne:ort",
  missing: "ist:vermisst",
  usedUp: "ist:leer",
}
const FLAG_TERM = /(?<!\S)(?:ohne:ort|ist:vermisst|ist:leer)(?!\S)/gi

export function parseSearchQuery(query: string): ParsedSearch {
  const categories: string[] = []
  const tags: string[] = []
  const flags = new Set<string>()
  const text = query
    .replace(
      FILTER_TERM,
      (_match, kind: string, quoted?: string, bare?: string) => {
        const value = (quoted ?? bare ?? "").trim()
        if (value) {
          ;(kind.toLowerCase() === "cat" ? categories : tags).push(value)
        }
        return " "
      },
    )
    .replace(FLAG_TERM, (term) => {
      flags.add(term.toLowerCase())
      return " "
    })
    .replace(/\s+/g, " ")
    .trim()
  return {
    text,
    categories,
    tags,
    withoutLocation: flags.has(FLAG_TERMS.withoutLocation),
    missing: flags.has(FLAG_TERMS.missing),
    usedUp: flags.has(FLAG_TERMS.usedUp),
  }
}

/** The search term that finds all items of one category */
export function categorySearchTerm(category: string): string {
  return `cat:"${category}"`
}

/** The search term that finds all items with one tag */
export function tagSearchTerm(tag: string): string {
  return `tag:"${tag}"`
}

/** Builds a query string from filters and free text */
export function buildSearchQuery({
  text,
  categories,
  tags,
  withoutLocation,
  missing,
  usedUp,
}: ParsedSearch): string {
  return [
    withoutLocation ? FLAG_TERMS.withoutLocation : "",
    missing ? FLAG_TERMS.missing : "",
    usedUp ? FLAG_TERMS.usedUp : "",
    ...categories.map(categorySearchTerm),
    ...tags.map(tagSearchTerm),
    text,
  ]
    .filter(Boolean)
    .join(" ")
}

/**
 * Turns a filter pattern into an SQL ILIKE pattern: `*` becomes `%`, and
 * the characters LIKE treats specially (`%`, `_`, `\`) match literally.
 */
export function patternToLike(pattern: string): string {
  return pattern.replace(/[\\%_]/g, (char) => `\\${char}`).replace(/\*/g, "%")
}

/**
 * Tags that narrow down a list of search results: the most frequent tags
 * among the results, without the active tag filters and without tags every
 * result has (those wouldn't narrow anything). Ignores case.
 */
export function narrowingTags(
  results: { tags: string[] | null }[],
  activeTags: string[],
  limit = 12,
): string[] {
  const active = new Set(activeTags.map((tag) => tag.toLowerCase()))
  const counts = new Map<string, { tag: string; count: number }>()

  for (const result of results) {
    // Count each tag once per item, even if it's stored twice
    const itemTags = new Map(
      (result.tags ?? []).map((tag) => [tag.toLowerCase(), tag]),
    )
    for (const [key, tag] of itemTags) {
      if (active.has(key)) continue
      const entry = counts.get(key)
      if (entry) entry.count++
      else counts.set(key, { tag, count: 1 })
    }
  }

  return [...counts.values()]
    .filter(({ count }) => count < results.length)
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "de"))
    .slice(0, limit)
    .map(({ tag }) => tag)
}
