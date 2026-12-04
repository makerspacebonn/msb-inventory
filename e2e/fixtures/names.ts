import { randomBytes } from "node:crypto"

/**
 * A unique item name that doesn't resemble other test items. Adding an item
 * asks "Ist es eins von diesen?" when similar names exist (UX-020), and
 * timestamps of tests started together share most of their digits, so a
 * random token is used instead.
 */
export const uniqueName = (label: string) =>
  `${label} ${randomBytes(5).toString("hex")}`
