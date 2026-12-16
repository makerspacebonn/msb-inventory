import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type {
  ShapeOutput,
  ZodRawShapeCompat,
} from "@modelcontextprotocol/sdk/server/zod-compat.js"
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js"
import { z } from "zod/v4"
import { requireAdmin } from "@/src/lib/access"
import { AppError, notFound } from "@/src/lib/errors"
import { LINK_KINDS } from "@/src/lib/itemLinks"
import { MAX_ITEM_PROPERTIES } from "@/src/lib/itemProperties"
import { saveItemAs } from "@/src/lib/itemWrites"
import { searchTextSchema } from "@/src/lib/listLimits"
import { createLocationAs, updateLocationAs } from "@/src/lib/locationWrites"
import { currentRequest, log } from "@/src/lib/log"
import { toPublicError } from "@/src/lib/publicError"
import { tokenAccess } from "@/src/lib/sessionAccess"
import {
  createSynonymGroupAs,
  deleteSynonymGroupAs,
  updateSynonymGroupAs,
} from "@/src/lib/synonymWrites"
import { MAX_LINE_LENGTH, MAX_TEXT_LENGTH } from "@/src/lib/textLimits"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { SearchSynonymRepository } from "@/src/repositories/SearchSynonymRepository"
import { TagsRepository } from "@/src/repositories/TagsRepository"
import { changedItemData, newItemData } from "./itemChanges"
import { itemView, locationView, locationViews } from "./views"

// The inventory for AI assistants such as Claude Code (AI-006): a member's
// token lets the assistant search, read, create and change items and
// locations as that member. Every change goes through the app's own saving,
// so it has the same checks and shows in the changelog under the member

const id = z.number().int().positive()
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
  lendable: z
    .boolean()
    .optional()
    .describe("May be borrowed and taken out of the space"),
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
  properties: z
    .array(z.object({ name: line, value: line }))
    .max(MAX_ITEM_PROPERTIES)
    .optional()
    .describe(
      'Details only some items have, e.g. {"name": "Durchmesser", "value": "6 mm"}; replaces all properties of the item. Reuse the names other items have',
    ),
  morestuff: text.optional().describe("Further notes"),
}

/** Enough for every tag of the inventory in one answer */
const MAX_LISTED_TAGS = 2000

const locationFields = {
  description: text.optional(),
  parentId: id
    .nullable()
    .optional()
    .describe("The location it is inside; null for a top-level location"),
}

/**
 * Runs a tool: its answer goes back as JSON; a refused change (AppError) is
 * told to the assistant as it is, anything else is logged and told as a
 * general error with its id
 */
async function run(
  tool: string,
  userId: string,
  step: () => Promise<unknown>,
): Promise<CallToolResult> {
  log.info("MCP tool called", { tool, userId })
  try {
    const answer = await step()
    return {
      content: [{ type: "text", text: JSON.stringify(answer, null, 2) }],
    }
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

/** The MCP server for one request, acting as `userId` */
export function inventoryServer(userId: string, version: string): McpServer {
  const server = new McpServer({ name: "msb-inventory", version })
  // One tool: its name is given once, and every answer and failure goes
  // through `run`. The SDK checks the arguments with `inputSchema` before
  // the callback runs, so they have the shape's types; TypeScript can't
  // follow that through the SDK's types for a generic shape
  const tool = <Shape extends ZodRawShapeCompat>(
    name: string,
    config: { description: string; inputSchema: Shape },
    step: (args: ShapeOutput<Shape>) => Promise<unknown>,
  ) => {
    server.registerTool<ZodRawShapeCompat, ZodRawShapeCompat>(
      name,
      config,
      (args) => run(name, userId, () => step(args as ShapeOutput<Shape>)),
    )
  }
  const items = new ItemRepository()
  const locations = new LocationRepository()

  tool(
    "search_items",
    {
      description:
        'Searches the inventory of Makerspace Bonn. Free text, plus filters like cat:"Messtechnik", tag:Akku, ohne:ort (items without a location). Returns at most 100 items.',
      inputSchema: { query: searchTextSchema },
    },
    async ({ query }) => {
      const found = await items.search(query)
      return found.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        locationId: item.locationId,
        locationName: item.locationName ?? null,
      }))
    },
  )

  tool(
    "list_tags",
    {
      description:
        'Lists the tags given to items, with how many items have each, most used first. Optionally only tags containing `search`. The items of a tag: search_items with tag:"<tag>".',
      inputSchema: {
        search: line.optional(),
        limit: z.number().int().min(1).max(MAX_LISTED_TAGS).default(200),
      },
    },
    async ({ search, limit }) => {
      const { tags, total } = await new TagsRepository().countTags(
        search?.trim() || undefined,
        limit,
      )
      return { total, tags }
    },
  )

  tool(
    "get_item",
    {
      description: "Reads one item with all its details and where it is.",
      inputSchema: { id },
    },
    async ({ id }) => {
      const item = await items.findById(id)
      if (!item) throw notFound("Item")
      return itemView(item)
    },
  )

  tool(
    "create_item",
    {
      description:
        "Creates an item. Shows in the app's changelog under the member who gave the token.",
      inputSchema: { name: line.min(1), ...itemFields },
    },
    async (fields) => itemView(await saveItemAs(newItemData(fields), userId)),
  )

  tool(
    "update_item",
    {
      description:
        "Changes the given fields of an item; the others stay as they are. A new locationId moves it there. Can be undone in the app's changelog.",
      inputSchema: { id, name: line.min(1).optional(), ...itemFields },
    },
    async ({ id, ...changes }) => {
      const before = await items.findById(id)
      if (!before) throw notFound("Item")
      return itemView(
        await saveItemAs(changedItemData(before, changes), userId),
      )
    },
  )

  tool(
    "search_locations",
    {
      description:
        "Finds locations (rooms, shelves, boxes) by name, with their path.",
      inputSchema: { query: searchTextSchema },
    },
    async ({ query }) => locationViews(await locations.search(query)),
  )

  tool(
    "get_location",
    {
      description:
        "Reads a location with what is inside: its sublocations and items. Without an id, the top-level locations.",
      inputSchema: { id: id.optional() },
    },
    async ({ id }) => {
      if (id === undefined) {
        const roots = await locations.findRootLocations()
        return { sublocations: await locationViews(roots) }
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
    },
  )

  tool(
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
    async (data) =>
      locationView(
        await createLocationAs({ ...data, parentLocationMarker: null }, userId),
      ),
  )

  tool(
    "update_location",
    {
      description:
        "Changes the given fields of a location. A new parentId moves it, with everything inside. Can be undone in the app's changelog.",
      inputSchema: { id, name: line.min(1).optional(), ...locationFields },
    },
    async (data) => {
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
    },
  )

  // Words that mean the same in a search (UX-062): everyone reads them,
  // only admins change them, as in the app
  const asAdmin = async () => requireAdmin(await tokenAccess(userId))
  const words = z
    .array(line)
    .min(2)
    .describe("Words or short phrases that mean the same, at least two")
  const synonymView = ({ id, words }: { id: number; words: string[] }) => ({
    id,
    words,
  })

  tool(
    "list_synonyms",
    {
      description:
        "Lists the groups of words that mean the same in a search: a search for one word of a group also finds items that only use another, so items need no tags just for another name.",
      inputSchema: {},
    },
    async () => (await new SearchSynonymRepository().list()).map(synonymView),
  )

  tool(
    "create_synonym_group",
    {
      description:
        "Adds a group of words that mean the same in a search. A word can be in one group only. Admins only; shows in the changelog.",
      inputSchema: { words },
    },
    async ({ words }) => {
      await asAdmin()
      return synonymView(await createSynonymGroupAs(words, userId))
    },
  )

  tool(
    "update_synonym_group",
    {
      description:
        "Replaces the words of a synonym group. Admins only; can be undone in the app's changelog.",
      inputSchema: { id, words },
    },
    async ({ id, words }) => {
      await asAdmin()
      return synonymView(await updateSynonymGroupAs(id, words, userId))
    },
  )

  tool(
    "delete_synonym_group",
    {
      description:
        "Removes a synonym group. Admins only; can be undone in the app's changelog.",
      inputSchema: { id },
    },
    async ({ id }) => {
      await asAdmin()
      await deleteSynonymGroupAs(id, userId)
      return { deleted: id }
    },
  )

  return server
}
