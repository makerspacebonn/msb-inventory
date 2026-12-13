import type {
  Item,
  PaginatedResult,
  ParentLocationMarker,
} from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { db } from "@/src/db"
import { diffFields } from "@/src/lib/changelogUtils"
import { AppError, errorMessage } from "@/src/lib/errors"
import { storeImage } from "@/src/lib/imageUtils"
import { idSchema, input, markerSchema } from "@/src/lib/input"
import { picturePaths, resolvePictures } from "@/src/lib/itemPictures"
import { itemSchema } from "@/src/lib/itemSchema"
import type { ItemLending, ItemLendings } from "@/src/lib/lending"
import { pageSchema, searchTextSchema } from "@/src/lib/listLimits"
import { currentRequest, log } from "@/src/lib/log"
import { toPublicError } from "@/src/lib/publicError"
import {
  hasSimilarityInput,
  rankSimilarItems,
  similarItemsInputSchema,
} from "@/src/lib/similarItems"
import { currentVisitor } from "@/src/lib/visitor"
import {
  authGuardMiddleware,
  authMiddleware,
} from "@/src/middleware/authMiddleware"
import { CategoryRepository } from "@/src/repositories/CategoryRepository"
import { recordChange } from "@/src/repositories/ChangelogRepository"
import { ItemGroupRepository } from "@/src/repositories/ItemGroupRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LendingRepository } from "@/src/repositories/LendingRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { recordItemView } from "@/src/repositories/StatsRepository"

/**
 * Searches the inventory, for the results page and the suggestions while
 * typing. Not counted here: see countSearch
 */
export const searchItems = createServerFn()
  .validator(input(searchTextSchema))
  .handler(async ({ data: query }): Promise<Item[]> => {
    const items = await new ItemRepository().search(query)
    // Results show which groups an item is in (UX-039)
    const groups = await new ItemGroupRepository().refsForItems(
      items.map(({ id }) => id),
    )
    return items.map((item) => ({ ...item, groups: groups.get(item.id) }))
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
  .validator(input(pageSchema(24)))
  .handler(async ({ data }): Promise<PaginatedResult<Item>> => {
    return new ItemRepository().findPaginated(data.page, data.pageSize)
  })

export const fetchItem = createServerFn()
  .validator(input(idSchema))
  .handler(async ({ data: itemId }) => {
    return new ItemRepository().findById(itemId)
  })

/** Item with its full location chain, plus the base URL for QR codes */
export const fetchItemWithLocation = createServerFn()
  .middleware([authMiddleware])
  .validator(input(z.object({ itemId: idSchema })))
  .handler(async ({ data: { itemId }, context }) => {
    const item = await new ItemRepository().findById(itemId)
    if (item?.locationId) {
      item.locationChain = await new LocationRepository().findChainForId(
        item.locationId,
      )
    }
    const groups = item
      ? await new ItemGroupRepository().findForItem(item.id)
      : []
    const lendings = item
      ? await itemLendings(item.id, context, new Date())
      : { current: null, announced: [] }
    const baseUrl = process.env.BASE_URL || ""
    return { item, baseUrl, groups, lendings }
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

/** Creates a new item or updates an existing one (when `id` is set) */
export const saveItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(itemSchema))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ success: boolean; item?: Item; error?: string }> => {
      const itemRepo = new ItemRepository()
      let beforeItem: Item | undefined

      if (data.id) {
        beforeItem = await itemRepo.findById(data.id)
        if (!beforeItem) {
          return { success: false, error: "Item nicht gefunden" }
        }
      }

      const { pictures, ...fields } = data
      const item: Partial<Item> = fields

      if (
        item.locationId &&
        !(await new LocationRepository().findById(item.locationId))
      ) {
        throw new AppError("NOT_FOUND", "Location nicht gefunden")
      }

      // A failed image upload must not silently save the item without it
      if (pictures) {
        try {
          Object.assign(
            item,
            await resolvePictures(
              pictures,
              beforeItem ? picturePaths(beforeItem) : [],
              (dataUrl) => storeImage(dataUrl, "items", context.userId),
            ),
          )
        } catch (e) {
          if (e instanceof AppError) throw e
          log.error("Saving the item's pictures failed", { error: e })
          return {
            success: false,
            error: errorMessage(
              toPublicError(e, currentRequest()?.id),
              "Bild konnte nicht gespeichert werden",
            ),
          }
        }
      }

      // Categories come from the curated list; a new one typed by an editor
      // is added to it (and an existing one reused, ignoring case)
      if (item.category?.trim()) {
        item.category = await new CategoryRepository().ensure(item.category)
      }

      // A new location answers where a missing item is
      if (
        beforeItem?.missingSince &&
        item.locationId &&
        item.locationId !== beforeItem.locationId
      ) {
        item.missingSince = null
      }

      // Only consumables can be used up
      if (item.consumable === false && beforeItem?.usedUpSince) {
        item.usedUpSince = null
      }

      // The item and its changelog entry are saved together or not at all
      const savedItem = await db.transaction(async (tx) => {
        const [saved] = (await new ItemRepository(tx).upsert(item)) || []
        if (!saved) return undefined

        // The pictures are tracked as the columns they were saved to
        const submittedFields = Object.keys(item)
        const changedFields = beforeItem
          ? diffFields(beforeItem, saved, submittedFields)
          : submittedFields
        if (changedFields.length > 0) {
          await recordChange(
            {
              entityType: "item",
              entityId: saved.id,
              changeType: beforeItem ? "update" : "create",
              userId: context.userId,
              before: beforeItem ?? null,
              after: saved,
              changedFields,
            },
            tx,
          )
        }
        return saved
      })

      if (!savedItem) {
        return { success: true }
      }
      return { success: true, item: savedItem }
    },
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
  const itemRepo = new ItemRepository()
  const beforeItem = await itemRepo.findById(itemId)

  if (!beforeItem) {
    return { success: false, message: "Item not found" }
  }

  await db.transaction(async (tx) => {
    const [updatedItem] =
      (await new ItemRepository(tx).upsert({
        id: itemId,
        locationId,
        parentLocationMarker,
        ...(locationId === null ? {} : { missingSince: null }),
      })) || []
    if (!updatedItem) return

    const changedFields = diffFields(beforeItem, updatedItem, [
      "locationId",
      "parentLocationMarker",
      "missingSince",
    ])
    if (changedFields.length > 0) {
      await recordChange(
        {
          entityType: "item",
          entityId: itemId,
          changeType: "update",
          userId,
          before: beforeItem,
          after: updatedItem,
          changedFields,
        },
        tx,
      )
    }
  })

  return { success: true }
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
    await db.transaction(async (tx) => {
      const items = new ItemRepository(tx)
      const before = await items.findById(itemId)
      if (!before) throw new AppError("NOT_FOUND", "Item nicht gefunden")
      if (missing === (before.missingSince !== null)) return
      if (missing && !before.locationId) {
        throw new AppError("INVALID_INPUT", "Das Item hat keinen Ort")
      }

      const [after] =
        (await items.upsert({
          id: itemId,
          missingSince: missing ? new Date() : null,
        })) ?? []
      if (!after) throw new AppError("NOT_FOUND", "Item nicht gefunden")
      await recordChange(
        {
          entityType: "item",
          entityId: itemId,
          changeType: "update",
          userId: context.userId,
          before,
          after,
          changedFields: ["missingSince"],
        },
        tx,
      )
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
    await db.transaction(async (tx) => {
      const items = new ItemRepository(tx)
      const before = await items.findById(itemId)
      if (!before) throw new AppError("NOT_FOUND", "Item nicht gefunden")
      if (usedUp === (before.usedUpSince !== null)) return
      if (usedUp && !before.consumable) {
        throw new AppError(
          "INVALID_INPUT",
          "Das Item ist kein Verbrauchsmaterial",
        )
      }

      const [after] =
        (await items.upsert({
          id: itemId,
          usedUpSince: usedUp ? new Date() : null,
        })) ?? []
      if (!after) throw new AppError("NOT_FOUND", "Item nicht gefunden")
      await recordChange(
        {
          entityType: "item",
          entityId: itemId,
          changeType: "update",
          userId: context.userId,
          before,
          after,
          changedFields: ["usedUpSince"],
        },
        tx,
      )
    })
  })

export const deleteItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: itemId, context }) => {
    const itemRepo = new ItemRepository()
    const item = await itemRepo.findById(itemId)

    if (!item) {
      return { success: false, message: "Item not found" }
    }

    // The image file is kept, so undoing the deletion restores it too
    const deleted = await db.transaction(async (tx) => {
      if (!(await new ItemRepository(tx).delete(itemId))) return false
      await recordChange(
        {
          entityType: "item",
          entityId: itemId,
          changeType: "delete",
          userId: context.userId,
          before: item,
          after: null,
          changedFields: Object.keys(item),
        },
        tx,
      )
      return true
    })

    return { success: deleted }
  })
