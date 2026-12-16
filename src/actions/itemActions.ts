import type {
  Item,
  PaginatedResult,
  ParentLocationMarker,
} from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { groupFor, itemsFor, withoutLocation } from "@/src/lib/hiddenLocations"
import { idSchema, input, markerSchema } from "@/src/lib/input"
import { NOT_NEEDED } from "@/src/lib/itemSaveRules"
import { itemSchema } from "@/src/lib/itemSchema"
import { saveItemAs } from "@/src/lib/itemWrites"
import {
  type ItemLending,
  type ItemLendings,
  isOwnLending,
} from "@/src/lib/lending"
import {
  MAX_FILTER_RESULTS,
  pageSchema,
  searchTextSchema,
  TEXT_SEARCH_LIMIT,
} from "@/src/lib/listLimits"
import { putAwayUndone } from "@/src/lib/putAway"
import { reorderChange, reorderSchema } from "@/src/lib/reorderNote"
import { wayOuts } from "@/src/lib/searchWayOuts"
import { serverConfig } from "@/src/lib/serverConfig"
import { refillUndone } from "@/src/lib/shoppingList"
import {
  hasSimilarityInput,
  rankSimilarItems,
  similarItemsInputSchema,
} from "@/src/lib/similarItems"
import { currentVisitor } from "@/src/lib/visitor"
import {
  authGuardMiddleware,
  authMiddleware,
  locationAccessMiddleware,
} from "@/src/middleware/authMiddleware"
import { ChangelogRepository } from "@/src/repositories/ChangelogRepository"
import { ItemGroupRepository } from "@/src/repositories/ItemGroupRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LendingRepository } from "@/src/repositories/LendingRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { recordItemView } from "@/src/repositories/StatsRepository"
import { tracked } from "@/src/repositories/tracked"

/**
 * Searches the inventory, for the results page and the suggestions while
 * typing. Not counted here: see countSearch
 */
/**
 * How a search ranks its results, only on the dev server: production
 * refuses it, since it would tell anyone what items the search skipped
 */
export const fetchSearchRanking = createServerFn()
  .validator(input(searchTextSchema))
  .handler(async ({ data: query }) => {
    if (!serverConfig().development) {
      throw new AppError("NOT_FOUND", "Nur auf dem Entwicklungsserver")
    }
    return new ItemRepository().explainRanking(query)
  })

export const searchItems = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query, context }) =>
    searchResults(query, TEXT_SEARCH_LIMIT, context.seesLocations),
  )

/**
 * Every match of a search, for the results page: its counts and narrowing
 * suggestions need all of them, not only the best (UX-073)
 */
export const searchAllItems = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query, context }) =>
    searchResults(query, MAX_FILTER_RESULTS, context.seesLocations),
  )

/** Search results with their groups and places, as the viewer may see them */
async function searchResults(
  query: string,
  textLimit: number,
  seesLocations: boolean,
): Promise<Item[]> {
  const items = await new ItemRepository().search(query, textLimit)
  // Results show which groups an item is in (UX-039) and where its
  // location is (UX-071)
  const [groups, paths] = await Promise.all([
    new ItemGroupRepository().refsForItems(items.map(({ id }) => id)),
    new LocationRepository().findPaths(locationIdsOf(items)),
  ])
  return itemsFor(
    seesLocations,
    items.map((item) => ({
      ...item,
      groups: groups.get(item.id),
      locationPath: item.locationId ? paths.get(item.locationId) : null,
    })),
  )
}

/** What the list of all items can be narrowed by (UX-073) */
export const fetchItemFacets = createServerFn()
  .middleware([locationAccessMiddleware])
  .handler(() => new ItemRepository().overallFacets(50))

/**
 * A search that found nothing: its ways out with how many results each
 * gives (UX-072)
 */
export const fetchWayOuts = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query }) => {
    const repository = new ItemRepository()
    return Promise.all(
      wayOuts(query).map(async (wayOut) => ({
        ...wayOut,
        count: (await repository.search(wayOut.query, MAX_FILTER_RESULTS))
          .length,
      })),
    )
  })

/** The locations the items are in, each once */
function locationIdsOf(items: { locationId: number | null }[]): number[] {
  return [...new Set(items.flatMap(({ locationId }) => locationId ?? []))]
}

/**
 * Existing items similar to a new one (UX-020), from its name and, after the
 * AI analysis, the description of its photo
 */
export const fetchSimilarItems = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(similarItemsInputSchema))
  .handler(async ({ data }): Promise<Item[]> => {
    if (!hasSimilarityInput(data)) return []
    const candidates = await new ItemRepository().findSimilarCandidates(data)
    return rankSimilarItems(candidates, data.description).map(
      ({ textRank, nameSimilarity, nameScore, score, ...item }) => item,
    )
  })

export const fetchPaginatedItems = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(pageSchema(24)))
  .handler(async ({ data, context }): Promise<PaginatedResult<Item>> => {
    const page = await new ItemRepository().findPaginated(
      data.page,
      data.pageSize,
    )
    return { ...page, items: itemsFor(context.seesLocations, page.items) }
  })

export const fetchItem = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) => {
    const item = await new ItemRepository().findById(itemId)
    return item && !context.seesLocations ? withoutLocation(item) : item
  })

/** Item with its full location chain, plus the base URL for QR codes */
export const fetchItemWithLocation = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(z.object({ itemId: idSchema })))
  .handler(async ({ data: { itemId }, context }) => {
    const { seesLocations } = context
    const found = await new ItemRepository().findById(itemId)
    const item = found && !seesLocations ? withoutLocation(found) : found
    if (item?.locationId) {
      item.locationChain = await new LocationRepository().findChainForId(
        item.locationId,
      )
    }
    const groups = item
      ? (await new ItemGroupRepository().findForItem(item.id)).map((group) =>
          groupFor(seesLocations, group),
        )
      : []
    const lendings = item
      ? await itemLendings(item.id, context, new Date())
      : { current: null, announced: [] }
    return {
      item,
      baseUrl: serverConfig().baseUrl,
      groups,
      lendings,
    }
  })

/**
 * Whether the item is lent out and until when (LEND-001), and the lendings
 * announced (LEND-004). Who has it is told only to that person and to
 * lending admins (LEND-003)
 */
async function itemLendings(
  itemId: number,
  viewer: { userId: string | null; canManageLendings: boolean },
  now: Date,
): Promise<ItemLendings> {
  const rows = await new LendingRepository().openForItem(itemId)
  const lendings = rows.map(
    (row): ItemLending => ({
      id: row.id,
      startedAt: row.startedAt,
      dueAt: row.dueAt,
      mine: isOwnLending(row.userId, viewer.userId),
      borrower: viewer.canManageLendings ? row.borrower : null,
    }),
  )
  const started = (lending: ItemLending) => lending.startedAt <= now
  return {
    current: lendings.find(started) ?? null,
    announced: lendings.filter((lending) => !started(lending)),
  }
}

/**
 * Counts a view of an item's page, sent by the page once a browser shows it.
 * Loading the page doesn't count, as crawlers load pages without showing
 * them; known crawlers are ignored here too (STATS-001)
 */
export const countItemView = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(input(z.object({ itemId: z.number().int().positive() })))
  .handler(async ({ data: { itemId }, context }) => {
    const visitor = await currentVisitor(context.userId)
    if (!visitor) return
    if (!(await new ItemRepository().findById(itemId))) return
    await recordItemView(itemId, visitor)
  })

/** Creates a new item or updates an existing one (when `id` is set) */
export const saveItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(itemSchema))
  .handler(
    async ({ data, context }): Promise<Item> =>
      saveItemAs(data, context.userId),
  )

/**
 * Sets (or clears, with locationId null) an item's location and records the
 * change in the changelog. Setting it, even to the same location, says where
 * the item is, so a report that it's missing goes away
 */
async function updateItemLocation(
  itemId: number,
  locationId: number | null,
  parentLocationMarker: ParentLocationMarker | null,
  userId: string | null,
) {
  await tracked("item", userId).update(itemId, () => ({
    locationId,
    parentLocationMarker,
    ...(locationId === null ? {} : { missingSince: null }),
  }))
}

export const setItemLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        itemId: idSchema,
        locationId: idSchema,
        parentLocationMarker: markerSchema.nullable(),
      }),
    ),
  )
  .handler(async ({ data, context }) =>
    updateItemLocation(
      data.itemId,
      data.locationId,
      data.parentLocationMarker,
      context.userId,
    ),
  )

/**
 * Puts an item into the place one is at (UX-079). Its old marker belonged
 * to the old place, so it goes; one can mark the new spot afterwards
 */
export const putItemAway = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemId: idSchema, locationId: idSchema })))
  .handler(async ({ data, context }) =>
    updateItemLocation(data.itemId, data.locationId, null, context.userId),
  )

/** Takes back putting an item away, right after (UX-079) */
export const undoPutAway = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemId: idSchema, locationId: idSchema })))
  .handler(async ({ data: { itemId, locationId }, context }) => {
    const last = await new ChangelogRepository().latestFor("item", itemId)
    const before = putAwayUndone(last, context.userId, locationId)
    if (!before) {
      throw new AppError(
        "CONFLICT",
        "Das lässt sich nicht mehr rückgängig machen",
      )
    }
    await tracked("item", context.userId).update(itemId, () => before)
  })

export const removeItemLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) =>
    updateItemLocation(itemId, null, null, context.userId),
  )

/**
 * Reports that an item isn't at its location, or that it's back (UX-016).
 * Repeating either changes nothing, so the first report's date stays
 */
export const setItemMissing = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({ itemId: z.number().int().positive(), missing: z.boolean() }),
    ),
  )
  .handler(async ({ data: { itemId, missing }, context }) => {
    await tracked("item", context.userId).update(itemId, (before) => {
      if (missing === (before.missingSince !== null)) return null
      if (missing && !before.locationId) {
        throw new AppError("INVALID_INPUT", "Das Item hat keinen Ort")
      }
      return { missingSince: missing ? new Date() : null }
    })
  })

/**
 * Reports that a consumable is used up, or that it was refilled (UX-017).
 * Repeating either changes nothing, so the first report's date stays
 */
export const setItemUsedUp = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({ itemId: z.number().int().positive(), usedUp: z.boolean() }),
    ),
  )
  .handler(async ({ data: { itemId, usedUp }, context }) => {
    await tracked("item", context.userId).update(itemId, (before) => {
      if (usedUp === (before.usedUpSince !== null)) return null
      if (usedUp && !before.consumable) {
        throw new AppError(
          "INVALID_INPUT",
          "Das Item ist kein Verbrauchsmaterial",
        )
      }
      return usedUp ? { usedUpSince: new Date() } : NOT_NEEDED
    })
  })

/**
 * Reports a consumable for reordering, optionally saying what to get and
 * where (STOCK-003); also changes the note of one reported before. The shop
 * link is kept as one of the item's sources
 */
export const reportReorder = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(reorderSchema))
  .handler(async ({ data: { itemId, ...reorder }, context }) => {
    await tracked("item", context.userId).update(itemId, (before) => {
      if (!before.consumable) {
        throw new AppError(
          "INVALID_INPUT",
          "Das Item ist kein Verbrauchsmaterial",
        )
      }
      return reorderChange(before, reorder, new Date())
    })
  })

/**
 * Says that someone ordered a used-up consumable, so nobody buys it twice,
 * or takes that back (STOCK-002). Repeating either changes nothing
 */
export const setItemOrdered = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({ itemId: z.number().int().positive(), ordered: z.boolean() }),
    ),
  )
  .handler(async ({ data: { itemId, ordered }, context }) => {
    await tracked("item", context.userId).update(itemId, (before) => {
      if (ordered === (before.orderedSince !== null)) return null
      if (ordered && before.usedUpSince === null) {
        throw new AppError("INVALID_INPUT", "Das Item ist nicht leer")
      }
      return ordered
        ? { orderedSince: new Date(), orderedBy: context.userId }
        : { orderedSince: null, orderedBy: null }
    })
  })

/**
 * Takes back "Aufgefüllt" from the shopping list, with the dates and who
 * ordered it as before (STOCK-002)
 */
export const undoRefill = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) => {
    const last = await new ChangelogRepository().latestFor("item", itemId)
    const before = refillUndone(last, context.userId)
    if (!before) {
      throw new AppError(
        "CONFLICT",
        "Das lässt sich nicht mehr rückgängig machen",
      )
    }
    await tracked("item", context.userId).update(itemId, () => before)
  })

/** The used-up consumables, for whoever buys or orders them (STOCK-002) */
export const fetchShoppingList = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async () => {
    const items = await new ItemRepository().shoppingList()
    // Where it goes back once refilled
    const paths = await new LocationRepository().findPaths(locationIdsOf(items))
    return items.map((item) => ({
      ...item,
      locationPath: item.locationId ? paths.get(item.locationId) : null,
    }))
  })

export const deleteItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) => {
    // The image file is kept, so undoing the deletion restores it too
    await tracked("item", context.userId).delete(itemId)
  })
