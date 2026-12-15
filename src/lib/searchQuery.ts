// Search queries can contain category, tag and property filters next to
// free text:
//   cat:"Elektrowerkzeug" tag:Akku bosch   or   cat:Elektro*
//   eig:"Durchmesser: 6 mm" (UX-057), or eig:Durchmesser for any value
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
  /** Properties as "Name: Wert" or a name only; an item needs all (UX-057) */
  properties: string[]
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
const FILTER_TERM = /(?<!\S)(cat|tag|eig):(?:"([^"]*)"|(\S+))/gi
const FILTER_LISTS = {
  cat: "categories",
  tag: "tags",
  eig: "properties",
} as const
const FLAG_TERMS: Record<SearchFlag, string> = {
  withoutLocation: "ohne:ort",
  missing: "ist:vermisst",
  usedUp: "ist:leer",
}
const FLAGS = Object.keys(FLAG_TERMS) as SearchFlag[]
// The terms hold no regex characters but ":", so they can go in as they are
const FLAG_TERM = new RegExp(
  `(?<!\\S)(?:${Object.values(FLAG_TERMS).join("|")})(?!\\S)`,
  "gi",
)

export function parseSearchQuery(query: string): ParsedSearch {
  const lists = { categories: [], tags: [], properties: [] } as Pick<
    ParsedSearch,
    "categories" | "tags" | "properties"
  >
  const flags = new Set<string>()
  const text = query
    .replace(
      FILTER_TERM,
      (_match, kind: string, quoted?: string, bare?: string) => {
        const value = (quoted ?? bare ?? "").trim()
        if (value) {
          lists[
            FILTER_LISTS[kind.toLowerCase() as keyof typeof FILTER_LISTS]
          ].push(value)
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
  const flagValues = Object.fromEntries(
    FLAGS.map((flag) => [flag, flags.has(FLAG_TERMS[flag])]),
  ) as Record<SearchFlag, boolean>
  return { text, ...lists, ...flagValues }
}

/** The search term that finds all items of one category */
export function categorySearchTerm(category: string): string {
  return `cat:"${category}"`
}

/** The search term that finds all items with one tag */
export function tagSearchTerm(tag: string): string {
  return `tag:"${tag}"`
}

/**
 * The search term that finds all items with a property (UX-057). A quote
 * would end the term early, so it becomes `*`, which matches it: 2,4" Zoll
 */
export function propertySearchTerm(property: string): string {
  return `eig:"${property.replaceAll('"', "*")}"`
}

/** A property filter's name and value; no value: any value */
export function propertyFilter(filter: string): {
  name: string
  value: string | null
} {
  const colon = filter.indexOf(":")
  if (colon < 0) return { name: filter.trim(), value: null }
  return {
    name: filter.slice(0, colon).trim(),
    value: filter.slice(colon + 1).trim() || null,
  }
}

/** Builds a query string from filters and free text */
export function buildSearchQuery(search: ParsedSearch): string {
  const { text, categories, tags, properties } = search
  return [
    ...FLAGS.filter((flag) => search[flag]).map((flag) => FLAG_TERMS[flag]),
    ...categories.map(categorySearchTerm),
    ...tags.map(tagSearchTerm),
    ...properties.map(propertySearchTerm),
    text,
  ]
    .filter(Boolean)
    .join(" ")
}

/**
 * The query after the search field's text changed on the results page
 * (UX-070): the field's text replaces the free text, the active filters
 * stay, and filters typed into the field are added (ignoring case).
 */
export function refineSearch(current: string, typed: string): string {
  const active = parseSearchQuery(current)
  // Without active filters the typed text is the search, as typed
  if (buildSearchQuery({ ...active, text: "" }) === "") return typed
  const added = parseSearchQuery(typed)
  const merge = (list: "categories" | "tags" | "properties") => {
    const known = new Set(active[list].map((value) => value.toLowerCase()))
    const fresh = added[list].filter((value) => {
      const key = value.toLowerCase()
      if (known.has(key)) return false
      known.add(key)
      return true
    })
    return [...active[list], ...fresh]
  }
  const flags = Object.fromEntries(
    FLAGS.map((flag) => [flag, active[flag] || added[flag]]),
  ) as Record<SearchFlag, boolean>
  return buildSearchQuery({
    text: added.text,
    categories: merge("categories"),
    tags: merge("tags"),
    properties: merge("properties"),
    ...flags,
  })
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

/** Largest id an item can have (a Postgres integer) */
const MAX_ITEM_ID = 2_147_483_647

/**
 * The item id a search text stands for, as printed on labels ("ID: 1585")
 * or typed ("1585", "#1585"); null for any other text (UX-048)
 */
export function itemIdIn(text: string): number | null {
  const match = /^(?:id:?\s*|#)?(\d{1,10})$/i.exec(text.trim())
  if (!match) return null
  const id = Number(match[1])
  return id >= 1 && id <= MAX_ITEM_ID ? id : null
}
