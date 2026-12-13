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
