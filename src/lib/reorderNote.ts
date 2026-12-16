import { z } from "zod"
import type { Item, ItemLink } from "@/src/app/types"
import { completeWebAddress, isWebAddress } from "./itemLinks"

// Reporting a consumable for reordering with what to get and where
// (STOCK-003): a short note, and a shop link kept as one of its sources

export const REORDER_NOTE_MAX = 200

const noteSchema = z
  .string()
  .trim()
  .max(REORDER_NOTE_MAX, `Höchstens ${REORDER_NOTE_MAX} Zeichen`)
  .transform((note) => note || null)

const shopSchema = z
  .string()
  .trim()
  .transform(completeWebAddress)
  .refine((url) => url === "" || isWebAddress(url), "Das ist keine Web-Adresse")
  .transform((url) => url || null)

/** What the dialog sends: both parts are optional and may be empty */
export const reorderSchema = z.object({
  itemId: z.number().int().positive(),
  note: noteSchema,
  shopUrl: shopSchema,
})

export type Reorder = z.output<typeof reorderSchema>

/** The links with the shop added as a source, unless it is there already */
export function withShopLink(
  links: ItemLink[] | null,
  url: string | null,
): ItemLink[] | null {
  if (!url || (links ?? []).some((link) => link.url === url)) return links
  return [...(links ?? []), { url, name: "", type: "shop" }]
}

type Before = Pick<Item, "consumable" | "usedUpSince" | "reorderNote" | "links">

/**
 * What reporting (or changing the note of) a used-up consumable writes;
 * null when it changes nothing. It stays used up since the first report
 */
export function reorderChange(
  before: Before,
  { note, shopUrl }: Pick<Reorder, "note" | "shopUrl">,
  now: Date,
): Partial<Before> | null {
  const change: Partial<Before> = {}
  if (before.usedUpSince === null) change.usedUpSince = now
  if (note !== before.reorderNote) change.reorderNote = note
  const links = withShopLink(before.links, shopUrl)
  if (links !== before.links) change.links = links
  return Object.keys(change).length > 0 ? change : null
}
