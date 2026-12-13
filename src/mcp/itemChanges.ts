import type { Item } from "@server/app/types"
import { linkKind } from "@/src/lib/itemLinks"
import { type ItemFormData, itemSchema } from "@/src/lib/itemSchema"

// What an AI assistant sends for an item, turned into what the item form
// would send, checked by the same schema (AI-006)

type AssistantLink = { url: string; type: string; name?: string }

/** The fields an assistant can set; left out means "as it is" */
export type ItemFields = {
  name?: string
  description?: string
  category?: string
  tags?: string[]
  manufacturer?: string
  model?: string
  consumable?: boolean
  locationId?: number
  links?: AssistantLink[]
  morestuff?: string
}

/** A link's name is empty when not given, as in the form */
const withLinkNames = (links: AssistantLink[]) =>
  links.map((link) => ({ ...link, name: link.name ?? "" }))

const given = (fields: ItemFields) => {
  const { links, ...rest } = fields
  return {
    ...Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    ),
    ...(links ? { links: withLinkNames(links) } : {}),
  }
}

/** What of a saved item can be changed */
type SavedItem = Pick<
  Item,
  | "id"
  | "name"
  | "description"
  | "locationId"
  | "tags"
  | "manufacturer"
  | "model"
  | "category"
  | "consumable"
  | "morestuff"
  | "links"
>

/** The item's current fields, as the item form sends them */
function formFields(item: SavedItem) {
  const orUndefined = <T>(value: T | null) => value ?? undefined
  return {
    id: item.id,
    name: item.name,
    description: orUndefined(item.description),
    locationId: orUndefined(item.locationId),
    tags: orUndefined(item.tags),
    manufacturer: orUndefined(item.manufacturer),
    model: orUndefined(item.model),
    category: orUndefined(item.category),
    consumable: item.consumable,
    morestuff: orUndefined(item.morestuff),
    // Links saved before UX-059 have no kind yet
    links: (item.links ?? []).map((link) => ({
      ...link,
      type: linkKind(link),
    })),
  }
}

/** A new item from what the assistant sent */
export function newItemData(
  fields: ItemFields & { name: string },
): ItemFormData {
  return itemSchema.parse(given(fields))
}

/**
 * The item with the assistant's changes; what wasn't sent stays. A move
 * drops its spot on the old location's photo, which doesn't fit the new one
 */
export function changedItemData(
  before: SavedItem,
  changes: ItemFields,
): ItemFormData {
  const moved =
    changes.locationId !== undefined && changes.locationId !== before.locationId
  return itemSchema.parse({
    ...formFields(before),
    ...given(changes),
    ...(moved ? { parentLocationMarker: null } : {}),
  })
}
