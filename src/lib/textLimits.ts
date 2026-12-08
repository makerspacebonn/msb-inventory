import { AppError } from "./errors"

/**
 * Most characters in a one-line field (name, tag, category ...). Tags and
 * categories are indexed, and Postgres can't index values over ~2700 bytes
 */
export const MAX_LINE_LENGTH = 500

/**
 * Most characters in a description. An item's texts together feed its
 * search vector, which Postgres limits to 1 MB
 */
export const MAX_TEXT_LENGTH = 50_000

const limitText = (max: number) =>
  `höchstens ${max.toLocaleString("de-DE")} Zeichen. Bitte kürze den Text.`

/** Shown at the field */
export const tooLongMessage = (max: number) => `Zu lang: ${limitText(max)}`

/** Refuses a location's texts that are too long, naming the field */
export function checkLocationTexts(texts: {
  name?: string
  description?: string
}) {
  if ((texts.name?.length ?? 0) > MAX_LINE_LENGTH) {
    throw new AppError(
      "TOO_LARGE",
      `Der Name ist zu lang: ${limitText(MAX_LINE_LENGTH)}`,
    )
  }
  if ((texts.description?.length ?? 0) > MAX_TEXT_LENGTH) {
    throw new AppError(
      "TOO_LARGE",
      `Die Beschreibung ist zu lang: ${limitText(MAX_TEXT_LENGTH)}`,
    )
  }
}
