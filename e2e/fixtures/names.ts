import { randomBytes } from "node:crypto"

/**
 * A unique item name that doesn't resemble other test items. Adding an item
 * asks "Ist es eins von diesen?" when similar names exist (UX-020), and
 * timestamps of tests started together share most of their digits, so a
 * random token is used instead.
 */
export const uniqueName = (label: string) =>
  `${label} ${randomBytes(5).toString("hex")}`

/**
 * A unique made-up word of letters only. The German full-text search
 * reduces words to their stem ("…batterien" → "…batteri"), but leaves words
 * with digits as they are, so tests of stemming need letters only
 */
export const uniqueWord = (prefix = "") =>
  prefix +
  Array.from(randomBytes(8), (byte) =>
    String.fromCharCode(97 + (byte % 26)),
  ).join("")
