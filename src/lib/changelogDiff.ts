import { z } from "zod"
import type { ChangeType } from "@/src/app/types"
import { entryAt } from "@/src/lib/entryAt"
import { formatMoment } from "@/src/lib/formatMoment"
import { GROUP_KIND_LABEL } from "@/src/lib/itemGroups"
import { propertySchema, propertyText } from "@/src/lib/itemProperties"

// What the changelog page shows of a change: which fields, their labels and
// values, and what changed inside a text or a list (ARCH-018)

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  description: "Beschreibung",
  locationId: "Ort",
  parentLocationMarker: "Position",
  imagePath: "Bild",
  extraImagePaths: "Weitere Bilder",
  tags: "Tags",
  manufacturer: "Hersteller",
  model: "Modell",
  category: "Kategorie",
  links: "Links",
  properties: "Eigenschaften",
  morestuff: "Weitere Infos",
  parentId: "Übergeordnet",
  missingSince: "Vermisst seit",
  consumable: "Verbrauchsmaterial",
  usedUpSince: "Leer seit",
  orderedSince: "Bestellt seit",
  reorderNote: "Notiz zum Nachbestellen",
  lendable: "Ausleihbar",
  maxLendingDays: "Längste Ausleihe (Tage)",
  kind: "Art",
  memberIds: "Items (Nummern)",
}

/** The German label of a stored field, or its own name if it has none */
export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] || field
}

/** Internal or generated fields the page never shows */
const HIDDEN_FIELDS = new Set([
  "searchVector",
  "searchableText",
  "createdAt",
  "updatedAt",
  // The entry itself says who ordered it (STOCK-002)
  "orderedBy",
])

type Values = Record<string, unknown> | null

/**
 * The fields a change shows: all set ones when created or deleted, else the
 * changed ones; null when the entry lacks the values for its kind
 */
export function shownFields(
  changeType: ChangeType,
  before: Values,
  after: Values,
  changedFields: string[] | null,
): string[] | null {
  const visible = (field: string) => !HIDDEN_FIELDS.has(field)
  const setIn = (values: Record<string, unknown>) =>
    Object.keys(values).filter(
      (field) => visible(field) && values[field] != null,
    )
  switch (changeType) {
    case "create":
      return after ? setIn(after) : null
    case "delete":
      return before ? setIn(before) : null
    case "update":
      return changedFields && before && after
        ? changedFields.filter(visible)
        : null
    default:
      return changeType satisfies never
  }
}

const EMPTY = "(leer)"
const DATE_FIELDS = new Set(["missingSince", "usedUpSince", "orderedSince"])
const storedProperties = z.array(propertySchema)

/** A stored value as the page shows it */
export function valueText(field: string, value: unknown): string {
  if (value === null || value === undefined) return EMPTY
  if (DATE_FIELDS.has(field) && typeof value === "string")
    return formatMoment(new Date(value))
  if (typeof value === "boolean") return value ? "ja" : "nein"
  if (field === "kind" && (value === "set" || value === "system"))
    return GROUP_KIND_LABEL[value]
  if (typeof value === "string") return value || EMPTY
  if (Array.isArray(value)) return listText(field, value)
  if (typeof value === "object") return JSON.stringify(value, null, 2)
  return String(value)
}

function listText(field: string, values: unknown[]): string {
  if (values.length === 0) return EMPTY
  const properties = storedProperties.safeParse(values)
  if (field === "properties" && properties.success)
    return properties.data.map(propertyText).join(", ")
  return values
    .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)))
    .join(", ")
}

export type ListChange = {
  removed: string[]
  unchanged: string[]
  added: string[]
}

const isPlain = (v: unknown) => typeof v === "string" || typeof v === "number"

/**
 * How a list of plain values (tags, ids) changed, or null when either side
 * isn't such a list. Kept values are listed in their new order
 */
export function listChange(before: unknown, after: unknown): ListChange | null {
  if (!Array.isArray(before) || !Array.isArray(after)) return null
  if (!before.every(isPlain) || !after.every(isPlain)) return null
  const old = before.map(String)
  const now = after.map(String)
  const had = new Set(old)
  const has = new Set(now)
  return {
    removed: old.filter((v) => !has.has(v)),
    unchanged: now.filter((v) => had.has(v)),
    added: now.filter((v) => !had.has(v)),
  }
}

/** Texts up to this length are compared word by word */
const INLINE_LIMIT = 500

/** Both values as texts, when both are short enough to compare word by word */
export function inlineTexts(
  before: unknown,
  after: unknown,
): [string, string] | null {
  const short = (v: unknown): v is string =>
    typeof v === "string" && v !== "" && v.length < INLINE_LIMIT
  return short(before) && short(after) ? [before, after] : null
}

export type DiffPart = { type: "unchanged" | "added" | "removed"; text: string }

/**
 * What changed between two texts, word by word: the longest run of words
 * both share stays, the rest is removed or added. Spaces count as words, so
 * the parts put together give back each text exactly
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const old = tokenize(before)
  const now = tokenize(after)
  const common = commonLengths(old, now)
  return mergeNeighbours(backtrack(old, now, common))
}

/** common[i][j]: longest common run of words in old[0..i) and now[0..j) */
function commonLengths(old: string[], now: string[]): number[][] {
  const common = Array.from({ length: old.length + 1 }, () =>
    Array<number>(now.length + 1).fill(0),
  )
  for (let i = 1; i <= old.length; i++) {
    const row = entryAt(common, i)
    const above = entryAt(common, i - 1)
    for (let j = 1; j <= now.length; j++) {
      row[j] =
        old[i - 1] === now[j - 1]
          ? entryAt(above, j - 1) + 1
          : Math.max(entryAt(above, j), entryAt(row, j - 1))
    }
  }
  return common
}

/** The words of both texts in order, each marked as kept, removed or added */
function backtrack(
  old: string[],
  now: string[],
  common: number[][],
): DiffPart[] {
  const parts: DiffPart[] = []
  let i = old.length
  let j = now.length
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && old[i - 1] === now[j - 1]) {
      parts.push({ type: "unchanged", text: entryAt(old, --i) })
      j--
    } else if (
      j > 0 &&
      (i === 0 ||
        entryAt(entryAt(common, i), j - 1) >=
          entryAt(entryAt(common, i - 1), j))
    ) {
      parts.push({ type: "added", text: entryAt(now, --j) })
    } else {
      parts.push({ type: "removed", text: entryAt(old, --i) })
    }
  }
  return parts.reverse()
}

/** Joins neighbouring parts of the same type into one */
function mergeNeighbours(parts: DiffPart[]): DiffPart[] {
  const merged: DiffPart[] = []
  for (const part of parts) {
    const last = merged.at(-1)
    if (last && last.type === part.type) last.text += part.text
    else merged.push({ ...part })
  }
  return merged
}

/** Splits a text into words and the spaces between them */
export function tokenize(text: string): string[] {
  return text.match(/\s+|\S+/gu) ?? []
}
