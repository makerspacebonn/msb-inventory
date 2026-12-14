import z from "zod/v4"
import type { ItemProperty } from "@/src/app/types"
import { MAX_LINE_LENGTH, tooLongMessage } from "./textLimits"

// Details only some items have, e.g. "Durchmesser: 6 mm" (UX-057)

/** Most properties one item can have */
export const MAX_ITEM_PROPERTIES = 30

const part = (missing: string) =>
  z
    .string()
    .trim()
    .min(1, missing)
    .max(MAX_LINE_LENGTH, tooLongMessage(MAX_LINE_LENGTH))

export const propertySchema = z.object({
  name: part("Bitte einen Namen eingeben, z. B. Durchmesser"),
  value: part("Bitte einen Wert eingeben, z. B. 6 mm"),
})

/** The names that appear more than once, ignoring case */
export function repeatedNames(properties: readonly ItemProperty[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const { name } of properties) {
    const key = name.trim().toLowerCase()
    if (seen.has(key)) repeated.add(name.trim())
    seen.add(key)
  }
  return [...repeated]
}

export const propertiesSchema = z
  .array(propertySchema)
  .max(MAX_ITEM_PROPERTIES, `Höchstens ${MAX_ITEM_PROPERTIES} Eigenschaften`)
  .superRefine((properties, ctx) => {
    const repeated = repeatedNames(properties)
    if (repeated.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: `Jede Eigenschaft nur einmal: ${repeated.join(", ")}`,
      })
    }
  })

/** "Durchmesser: 6 mm", as the changelog and assistants show a property */
export const propertyText = ({ name, value }: ItemProperty) =>
  `${name}: ${value}`

/** Most properties the AI may suggest for one item (AI-008) */
export const MAX_SUGGESTED_PROPERTIES = 10

/** What an AI writes when it doesn't know a value */
const UNKNOWN_VALUE = /^(null|unbekannt|k\.? ?a\.?|n\/a|-|–|\?)?$/i

/**
 * The properties worth offering of what the AI suggested (AI-008): with a
 * real value, each name once, in the spelling other items use, at most
 * MAX_SUGGESTED_PROPERTIES
 */
export function suggestedProperties(
  suggested: readonly { name: string; wert: string | null }[],
  /** Property names in use, most used first */
  knownNames: readonly string[],
): ItemProperty[] {
  const spelling = new Map<string, string>()
  for (const name of knownNames) {
    const key = name.toLowerCase()
    if (!spelling.has(key)) spelling.set(key, name)
  }
  const seen = new Set<string>()
  const kept: ItemProperty[] = []
  for (const { name, wert } of suggested) {
    const trimmedName = name.trim()
    const value = (wert ?? "").trim()
    const key = trimmedName.toLowerCase()
    if (!trimmedName || UNKNOWN_VALUE.test(value) || seen.has(key)) continue
    seen.add(key)
    kept.push({ name: spelling.get(key) ?? trimmedName, value })
  }
  return kept.slice(0, MAX_SUGGESTED_PROPERTIES)
}

/**
 * The suggested properties added to the ones entered: a name already
 * entered keeps its value
 */
export function withSuggestedProperties(
  entered: readonly ItemProperty[],
  suggested: readonly ItemProperty[],
): ItemProperty[] {
  const names = new Set(entered.map(({ name }) => name.trim().toLowerCase()))
  return [
    ...entered,
    ...suggested.filter(({ name }) => !names.has(name.toLowerCase())),
  ]
}

/** A property name in use with its values, both most used first (UX-057) */
export type PropertyUsage = { name: string; values: string[] }

/**
 * The names and their values, from how often each name-value pair is used:
 * names that differ only in case count as one, in their most used spelling
 */
export function usageOf(
  rows: readonly { name: string; value: string; uses: number }[],
): PropertyUsage[] {
  type Tally = { total: number; spellings: Map<string, number> }
  const tally = (
    map: Map<string, Tally>,
    key: string,
    text: string,
    n: number,
  ) => {
    const entry = map.get(key) ?? { total: 0, spellings: new Map() }
    entry.total += n
    entry.spellings.set(text, (entry.spellings.get(text) ?? 0) + n)
    map.set(key, entry)
  }
  // Each tally has counted at least one spelling
  const mostUsed = <K>(map: Map<K, number>): K => {
    const [top] = [...map].sort((a, b) => b[1] - a[1])
    if (!top) throw new Error("A tally without spellings")
    return top[0]
  }
  const byTotal = (a: [string, Tally], b: [string, Tally]) =>
    b[1].total - a[1].total || a[0].localeCompare(b[0])

  const names = new Map<string, Tally>()
  const values = new Map<string, Map<string, Tally>>()
  for (const { name, value, uses } of rows) {
    const key = name.toLowerCase()
    tally(names, key, name, uses)
    const ofName = values.get(key) ?? new Map<string, Tally>()
    tally(ofName, value.toLowerCase(), value, uses)
    values.set(key, ofName)
  }
  return [...names].sort(byTotal).map(([key, { spellings }]) => ({
    name: mostUsed(spellings),
    values: [...(values.get(key) ?? [])]
      .sort(byTotal)
      .map(([, value]) => mostUsed(value.spellings)),
  }))
}

/** The values other items have for a name, ignoring case */
export function valuesFor(
  usage: readonly PropertyUsage[],
  name: string,
): string[] {
  const key = name.trim().toLowerCase()
  return usage.find((entry) => entry.name.toLowerCase() === key)?.values ?? []
}
