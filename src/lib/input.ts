/**
 * SEC-006: the input check of every server function. `.validator(input(schema))`
 * refuses invalid input with INVALID_INPUT and a message saying what is wrong,
 * instead of letting it reach the database (TanStack would turn a schema's
 * issues into a general error). A fitness test (`serverFnInput.test.ts`)
 * makes sure no server function skips it.
 */
import { z } from "zod"
import "./zodConfig"
import { AppError } from "./errors"

/** The value's type for callers is the schema's input type */
export function input<S extends z.ZodType>(
  schema: S,
): (value: z.input<S>) => z.output<S> {
  return (value) => {
    const result = schema.safeParse(value)
    if (result.success) return result.data
    const [issue] = result.error.issues
    // A failed parse always has an issue; the fallback only keeps it an AppError
    if (!issue) throw new AppError("INVALID_INPUT", "Ungültige Eingabe")
    const field = issue.path.map(String).join(".")
    // Zod's message says what is wrong, e.g. "Ungültige Eingabe: erwartet Zahl"
    throw new AppError(
      "INVALID_INPUT",
      field ? `„${field}“ – ${issue.message}` : issue.message,
    )
  }
}

/** The id of a stored item, location or changelog entry */
export const idSchema = z.number().int().positive()

/** Where a marker sits on a location's photo, in percent */
export const markerPosition = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
})

/** A marker on the photo of the location `id` */
export const markerSchema = markerPosition.extend({ id: idSchema })

/** An uploaded image as a data URL; its content is checked when stored */
export const imageDataSchema = z.string().startsWith("data:image/")
