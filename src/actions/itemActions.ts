import type {
  Item,
  PaginatedResult,
  ParentLocationMarker,
} from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError, notFound } from "@/src/lib/errors"
import { groupFor, itemsFor, withoutLocation } from "@/src/lib/hiddenLocations"
import { storeImage } from "@/src/lib/imageUtils"
import { idSchema, input, markerSchema } from "@/src/lib/input"
import { picturePaths, resolvePictures } from "@/src/lib/itemPictures"
import { withSaveRules } from "@/src/lib/itemSaveRules"
import { itemSchema } from "@/src/lib/itemSchema"
import type { ItemLending, ItemLendings } from "@/src/lib/lending"
import { pageSchema, searchTextSchema } from "@/src/lib/listLimits"
import { currentRequest, log } from "@/src/lib/log"
import { toPublicError } from "@/src/lib/publicError"
import { serverConfig } from "@/src/lib/serverConfig"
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
import { CategoryRepository } from "@/src/repositories/CategoryRepository"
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
export const searchItems = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query, context }): Promise<Item[]> => {
    const items = await new ItemRepository().search(query)
    // Results show which groups an item is in (UX-039)
    const groups = await new ItemGroupRepository().refsForItems(
      items.map(({ id }) => id),
    )
    return itemsFor(
      context.seesLocations,
      items.map((item) => ({ ...item, groups: groups.get(item.id) })),
    )
  })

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
      mine: row.userId === viewer.userId,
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

/**
 * Stores newly added pictures and returns the item's picture columns. A
 * failed upload stops the save, so the item isn't saved without them
 */
async function storePictures(
  pictures: Parameters<typeof resolvePictures>[0],
  before: Item | undefined,
  userId: string,
) {
  try {
    return await resolvePictures(
      pictures,
      before ? picturePaths(before) : [],
      (dataUrl) => storeImage(dataUrl, "items", userId),
    )
  } catch (e) {
    if (e instanceof AppError) throw e
    log.error("Saving the item's pictures failed", { error: e })
    throw toPublicError(e, currentRequest()?.id)
  }
}

/** Creates a new item or updates an existing one (when `id` is set) */
export const saveItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(itemSchema))
  .handler(async ({ data, context }): Promise<Item> => {
    const itemRepo = new ItemRepository()
    let beforeItem: Item | undefined

    if (data.id) {
      beforeItem = await itemRepo.findById(data.id)
      if (!beforeItem) throw notFound("Item")
    }

    const { pictures, ...fields } = data
    const item: Partial<Item> = fields

    if (
      item.locationId &&
      !(await new LocationRepository().findById(item.locationId))
    ) {
      throw notFound("Location")
    }

    if (pictures) {
      Object.assign(
        item,
        await storePictures(pictures, beforeItem, context.userId),
      )
    }

    // Categories come from the curated list; a new one typed by an editor
    // is added to it (and an existing one reused, ignoring case)
    if (item.category?.trim()) {
      item.category = await new CategoryRepository().ensure(item.category)
    }

    // The pictures are tracked as the columns they were saved to
    const items = tracked("item", context.userId)
    const ruled = withSaveRules(item, beforeItem)
    return beforeItem
      ? items.update(beforeItem.id, () => ruled)
      : items.create(ruled)
  })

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
      return { usedUpSince: usedUp ? new Date() : null }
    })
  })

export const deleteItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) => {
    // The image file is kept, so undoing the deletion restores it too
    await tracked("item", context.userId).delete(itemId)
  })
