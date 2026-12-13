/**
 * Rules for item tags, shared by the AI analysis and the one-time tag cleanup.
 *
 * Tags should help to find an item. Colors, materials and generic words
 * (already covered by the category) don't, so they are removed.
 */

const COLORS = [
  "schwarz",
  "weiß",
  "weiss",
  "grau",
  "rot",
  "blau",
  "grün",
  "gruen",
  "gelb",
  "silber",
  "orange",
  "braun",
  "lila",
  "violett",
  "pink",
  "rosa",
  "gold",
  "beige",
  "türkis",
  "transparent",
  "bunt",
  "mehrfarbig",
]

const MATERIALS = [
  "metall",
  "kunststoff",
  "plastik",
  "aluminium",
  "holz",
  "gummi",
  "stahl",
  "edelstahl",
  "glas",
]

const GENERIC = [
  "elektronik",
  // former category names, generic once the curated categories exist
  "elektronikbauteil",
  "elektronikbauteile",
  "elektronikkomponente",
  "elektronikkomponenten",
  "elektronik-komponente",
  "elektronik-komponenten",
  "elektronikmodul",
  "elektronik-modul",
  "elektronikzubehör",
  "elektronik-zubehör",
  "modul",
  "module",
  "prototyping",
  "diy",
  "digital",
  "werkzeug",
  "komponente",
  "komponenten",
  "bauteil",
  "bauteile",
  "basteln",
  "technik",
  "hobby",
  "set",
  "zubehör",
  "gerät",
  // too general to find anything (AI-007)
  "werkstatt",
  "handwerk",
  "elektrotechnik",
]

const STOP_TAGS = new Set([...COLORS, ...MATERIALS, ...GENERIC])

const normalize = (tag: string) => tag.trim().toLowerCase()

export function isStopTag(tag: string): boolean {
  return STOP_TAGS.has(normalize(tag))
}

/**
 * Picks one spelling per tag (case-insensitive): the most used one,
 * on a tie the one seen first. Returns lowercase tag → spelling.
 */
export function buildCanonicalSpellings(
  allTags: string[],
): Map<string, string> {
  const counts = new Map<string, Map<string, number>>()
  for (const raw of allTags) {
    const tag = raw.trim()
    if (!tag) continue
    const key = normalize(tag)
    const spellings = counts.get(key) ?? new Map<string, number>()
    spellings.set(tag, (spellings.get(tag) ?? 0) + 1)
    counts.set(key, spellings)
  }

  const canonical = new Map<string, string>()
  for (const [key, spellings] of counts) {
    let best = ""
    let bestCount = 0
    for (const [spelling, count] of spellings) {
      if (count > bestCount) {
        best = spelling
        bestCount = count
      }
    }
    canonical.set(key, best)
  }
  return canonical
}

type CleanTagsOptions = {
  // Values already stored elsewhere on the item, e.g. category and manufacturer
  redundant?: (string | null | undefined)[]
  canonical?: Map<string, string>
}

/**
 * Removes stop tags and tags that repeat other item fields,
 * unifies spellings and drops duplicates. Keeps the original order.
 */
export function cleanTags(
  tags: string[],
  { redundant: redundantValues = [], canonical }: CleanTagsOptions = {},
): string[] {
  const redundant = new Set(
    redundantValues.filter((v): v is string => !!v).map(normalize),
  )
  const seen = new Set<string>()
  const result: string[] = []

  for (const raw of tags) {
    const tag = raw.trim()
    const key = normalize(tag)
    if (!tag || STOP_TAGS.has(key) || redundant.has(key) || seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(canonical?.get(key) ?? tag)
  }
  return result
}

/** Most tags the AI may suggest for one item (AI-007) */
export const MAX_SUGGESTED_TAGS = 5

/** A number, maybe with a unit: "36V", "320", "5 mm", "2,5A" */
const BARE_VALUE = /^[\d.,]+\s*[\p{L}µ°%Ω]{0,4}$/u

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Whether a text has a word or phrase as whole words, regardless of case */
export function mentions(text: string, phrase: string): boolean {
  const words = phrase.trim().split(/\s+/).map(escapeRegExp).join("\\s+")
  return new RegExp(`(?<![\\p{L}\\d])${words}(?![\\p{L}\\d])`, "iu").test(text)
}

/**
 * The tags worth keeping of what the AI suggested for an item (AI-007):
 * cleaned as `cleanTags` does, without bare values and without words the
 * search finds anyway, because the item's text has them or a word that
 * means the same (UX-062). Tags the inventory already uses come first, in
 * their spelling; at most MAX_SUGGESTED_TAGS
 */
export function suggestedTags(
  tags: string[],
  {
    text,
    redundant,
    existing,
    synonymGroups,
  }: {
    /** The item's name and description */
    text: string
    /** Category, manufacturer, model */
    redundant: (string | null | undefined)[]
    /** Tags the inventory uses: lowercase → spelling */
    existing: Map<string, string>
    synonymGroups: readonly (readonly string[])[]
  },
): string[] {
  const foundAnyway = (tag: string) =>
    mentions(text, tag) ||
    synonymGroups.some(
      (group) =>
        group.some((word) => normalize(word) === normalize(tag)) &&
        group.some((word) => mentions(text, word)),
    )
  const kept = cleanTags(tags, { redundant, canonical: existing }).filter(
    (tag) => !BARE_VALUE.test(tag) && !foundAnyway(tag),
  )
  const isKnown = (tag: string) => existing.has(normalize(tag))
  return [
    ...kept.filter(isKnown),
    ...kept.filter((tag) => !isKnown(tag)),
  ].slice(0, MAX_SUGGESTED_TAGS)
}
