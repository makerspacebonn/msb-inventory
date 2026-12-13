import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { Item, Location } from "@server/app/types"
import { z } from "zod/v4"
import { AppError, notFound } from "@/src/lib/errors"
import { LINK_KINDS, linkKind } from "@/src/lib/itemLinks"
import { itemSchema } from "@/src/lib/itemSchema"
import { saveItemAs } from "@/src/lib/itemWrites"
import { searchTextSchema } from "@/src/lib/listLimits"
import { createLocationAs, updateLocationAs } from "@/src/lib/locationWrites"
import { currentRequest, log } from "@/src/lib/log"
import { toPublicError } from "@/src/lib/publicError"
import { serverConfig } from "@/src/lib/serverConfig"
import { MAX_LINE_LENGTH, MAX_TEXT_LENGTH } from "@/src/lib/textLimits"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { TagsRepository } from "@/src/repositories/TagsRepository"

// The inventory for AI assistants such as Claude Code (AI-006): a member's
// token lets the assistant search, read, create and change items and
// locations as that member. Every change goes through the app's own saving,
// so it has the same checks and shows in the changelog under the member

const id = z.number().int().positive()

/** Enough for every tag of the inventory in one answer */
const MAX_LISTED_TAGS = 2000
const line = z.string().max(MAX_LINE_LENGTH)
const text = z.string().max(MAX_TEXT_LENGTH)

/** What can be set on an item; all optional, for changes */
const itemFields = {
  description: text.optional().describe("What it is and what it's for"),
  category: line.optional().describe("One category, e.g. Messtechnik"),
  tags: z.array(line).max(30).optional().describe("Search words"),
  manufacturer: line.optional(),
  model: line.optional(),
  consumable: z
    .boolean()
    .optional()
    .describe("Used up when used, like glue or screws"),
  locationId: id.optional().describe("The location it is kept at"),
  links: z
    .array(
      z.object({
        url: z.string().max(2000),
        type: z.enum(LINK_KINDS),
        name: line.optional(),
      }),
    )
    .max(20)
    .optional()
    .describe("Replaces all links of the item"),
  morestuff: text.optional().describe("Further notes"),
}

const locationFields = {
  description: text.optional(),
  parentId: id
    .nullable()
    .optional()
    .describe("The location it is inside; null for a top-level location"),
}

type Result = { content: { type: "text"; text: string }[]; isError?: true }

const json = (value: unknown): Result => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
})

/**
 * Runs a tool: a refused change (AppError) is told to the assistant as it
 * is, anything else is logged and told as a general error with its id
 */
async function run(
  tool: string,
  userId: string,
  step: () => Promise<unknown>,
): Promise<Result> {
  log.info("MCP tool called", { tool, userId })
  try {
    return json(await step())
  } catch (error) {
    const shown = toPublicError(error, currentRequest()?.id)
    if (!(error instanceof AppError)) {
      log.error("MCP tool failed", { tool, userId, error })
    }
    const message =
      shown instanceof AppError ? shown.message : "Unerwarteter Fehler"
    return { content: [{ type: "text", text: message }], isError: true }
  }
}

/** Where things are, as the app shows it: "Werkstatt → Werkbank 1" */
async function pathOf(locationId: number | null | undefined) {
  if (!locationId) return null
  const chain = await new LocationRepository().findChainForId(locationId)
  return chain
    .reverse()
    .map((location) => location.name)
    .join(" → ")
}

const itemUrl = (itemId: number) => `${serverConfig().baseUrl}/i/${itemId}`
const locationUrl = (locationId: number) =>
  `${serverConfig().baseUrl}/locations?id=${locationId}`

/** An item as the assistant reads it */
async function itemView(item: Item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    tags: item.tags ?? [],
    manufacturer: item.manufacturer,
    model: item.model,
    consumable: item.consumable,
    locationId: item.locationId,
    locationPath: await pathOf(item.locationId),
    links: item.links ?? [],
    morestuff: item.morestuff,
    missingSince: item.missingSince,
    url: itemUrl(item.id),
  }
}

async function locationView(location: Location) {
  return {
    id: location.id,
    name: location.name,
    description: location.description,
    parentId: location.parentId ?? null,
    path: await pathOf(location.id),
    url: locationUrl(location.id),
  }
}

/** The item's current fields, as the item form sends them */
function formFields(item: Item) {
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

/** Fills in a link's name, as the form does: empty when not given */
const withLinkNames = (links: { url: string; type: string; name?: string }[]) =>
  links.map((link) => ({ ...link, name: link.name ?? "" }))

/** The MCP server for one request, acting as `userId` */
export function inventoryServer(userId: string, version: string): McpServer {
  const server = new McpServer({ name: "msb-inventory", version })
  const items = new ItemRepository()
  const locations = new LocationRepository()

  server.registerTool(
    "search_items",
    {
      description:
        'Searches the inventory of Makerspace Bonn. Free text, plus filters like cat:"Messtechnik", tag:Akku, ohne:ort (items without a location). Returns at most 100 items.',
      inputSchema: { query: searchTextSchema },
    },
    ({ query }) =>
      run("search_items", userId, async () => {
        const found = await items.search(query)
        return found.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          locationId: item.locationId,
          locationName: item.locationName ?? null,
        }))
      }),
  )

  server.registerTool(
    "list_tags",
    {
      description:
        'Lists the tags given to items, with how many items have each, most used first. Optionally only tags containing `search`. The items of a tag: search_items with tag:"<tag>".',
      inputSchema: {
        search: line.optional(),
        limit: z.number().int().min(1).max(MAX_LISTED_TAGS).default(200),
      },
    },
    ({ search, limit }) =>
      run("list_tags", userId, async () => {
        const { tags, total } = await new TagsRepository().countTags(
          search?.trim() || undefined,
          limit,
        )
        return { total, tags }
      }),
  )

  server.registerTool(
    "get_item",
    {
      description: "Reads one item with all its details and where it is.",
      inputSchema: { id },
    },
    ({ id }) =>
      run("get_item", userId, async () => {
        const item = await items.findById(id)
        if (!item) throw notFound("Item")
        return itemView(item)
      }),
  )

  server.registerTool(
    "create_item",
    {
      description:
        "Creates an item. Shows in the app's changelog under the member who gave the token.",
      inputSchema: { name: line.min(1), ...itemFields },
    },
    ({ links, ...fields }) =>
      run("create_item", userId, async () => {
        const data = itemSchema.parse({
          ...fields,
          ...(links ? { links: withLinkNames(links) } : {}),
        })
        return itemView(await saveItemAs(data, userId))
      }),
  )

  server.registerTool(
    "update_item",
    {
      description:
        "Changes the given fields of an item; the others stay as they are. A new locationId moves it there. Can be undone in the app's changelog.",
      inputSchema: { id, name: line.min(1).optional(), ...itemFields },
    },
    ({ id, links, ...changes }) =>
      run("update_item", userId, async () => {
        const before = await items.findById(id)
        if (!before) throw notFound("Item")
        const moved =
          changes.locationId !== undefined &&
          changes.locationId !== before.locationId
        const data = itemSchema.parse({
          ...formFields(before),
          ...Object.fromEntries(
            Object.entries(changes).filter(([, value]) => value !== undefined),
          ),
          ...(links ? { links: withLinkNames(links) } : {}),
          // Its spot on the old location's photo doesn't fit the new one
          ...(moved ? { parentLocationMarker: null } : {}),
        })
        return itemView(await saveItemAs(data, userId))
      }),
  )

  server.registerTool(
    "search_locations",
    {
      description:
        "Finds locations (rooms, shelves, boxes) by name, with their path.",
      inputSchema: { query: searchTextSchema },
    },
    ({ query }) =>
      run("search_locations", userId, async () =>
        Promise.all((await locations.search(query)).map(locationView)),
      ),
  )

  server.registerTool(
    "get_location",
    {
      description:
        "Reads a location with what is inside: its sublocations and items. Without an id, the top-level locations.",
      inputSchema: { id: id.optional() },
    },
    ({ id }) =>
      run("get_location", userId, async () => {
        if (id === undefined) {
          const roots = await locations.findRootLocations()
          return { sublocations: await Promise.all(roots.map(locationView)) }
        }
        const location = await locations.findById(id)
        if (!location) throw notFound("Location")
        const [children, inside] = await Promise.all([
          locations.findByParentId(id),
          items.findByLocationId(id),
        ])
        return {
          ...(await locationView(location)),
          sublocations: children.map(({ id, name }) => ({ id, name })),
          items: inside.map(({ id, name }) => ({ id, name })),
        }
      }),
  )

  server.registerTool(
    "create_location",
    {
      description:
        "Creates a location, inside another one or at the top level. Shows in the app's changelog.",
      inputSchema: {
        name: line.min(1),
        description: locationFields.description,
        parentId: id.nullable().default(null),
      },
    },
    (data) =>
      run("create_location", userId, async () =>
        locationView(
          await createLocationAs(
            { ...data, parentLocationMarker: null },
            userId,
          ),
        ),
      ),
  )

  server.registerTool(
    "update_location",
    {
      description:
        "Changes the given fields of a location. A new parentId moves it, with everything inside. Can be undone in the app's changelog.",
      inputSchema: { id, name: line.min(1).optional(), ...locationFields },
    },
    (data) =>
      run("update_location", userId, async () => {
        const before = await locations.findById(data.id)
        if (!before) throw notFound("Location")
        const moved =
          data.parentId !== undefined && data.parentId !== before.parentId
        const location = await updateLocationAs(
          // Its spot on the old parent's photo doesn't fit the new one
          { ...data, ...(moved ? { parentLocationMarker: null } : {}) },
          userId,
        )
        if (!location) throw notFound("Location")
        return locationView(location)
      }),
  )

  return server
}
