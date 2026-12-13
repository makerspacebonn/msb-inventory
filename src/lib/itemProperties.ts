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
