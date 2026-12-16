import type { Item, ItemProperty } from "@server/app/types"
import { AppError } from "@/src/lib/errors"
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
  lendable?: boolean
  locationId?: number
  links?: AssistantLink[]
  properties?: ItemProperty[]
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
  | "lendable"
  | "morestuff"
  | "links"
  | "properties"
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
    lendable: item.lendable,
    morestuff: orUndefined(item.morestuff),
    properties: item.properties,
    // Links saved before UX-059 have no kind yet
    links: (item.links ?? []).map((link) => ({
      ...link,
      type: linkKind(link),
    })),
  }
}

/**
 * The data checked like the item form checks it; what's wrong is told with
 * the form's messages, so the assistant can correct it
 */
function checked(data: unknown): ItemFormData {
  const result = itemSchema.safeParse(data)
  if (result.success) return result.data
  const problems = result.error.issues.map((issue) =>
    issue.path.length > 0
      ? `${issue.path.join(".")}: ${issue.message}`
      : issue.message,
  )
  throw new AppError("INVALID_INPUT", problems.join("; "))
}

/** A new item from what the assistant sent */
export function newItemData(
  fields: ItemFields & { name: string },
): ItemFormData {
  return checked(given(fields))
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
  return checked({
    ...formFields(before),
    ...given(changes),
    ...(moved ? { parentLocationMarker: null } : {}),
  })
}
