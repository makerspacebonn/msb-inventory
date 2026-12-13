import { createServerFn } from "@tanstack/react-start"
import { inArray } from "drizzle-orm"
import z from "zod/v4"
import { db } from "@/src/db"
import { ItemTable } from "@/src/drizzle/schema"
import { input } from "@/src/lib/input"
import { labelSheetChangeSchema } from "@/src/lib/labelSheetState"
import { serverConfig } from "@/src/lib/serverConfig"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"
import { LabelSheetRepository } from "@/src/repositories/LabelSheetRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"

const idList = z.array(z.number().int().positive()).max(1000)

/**
 * Current names (and paths for locations) of the items and locations on a
 * label sheet, plus the app's address for the QR codes
 */
export const fetchLabelData = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemIds: idList, locationIds: idList })))
  .handler(async ({ data }) => {
    const [items, locations] = await Promise.all([
      data.itemIds.length > 0
        ? db
            .select({ id: ItemTable.id, name: ItemTable.name })
            .from(ItemTable)
            .where(inArray(ItemTable.id, data.itemIds))
        : [],
      new LocationRepository().findLabelInfo(data.locationIds),
    ])
    return { baseUrl: serverConfig().baseUrl, items, locations }
  })

/** A location and all its sublocations, for labelling a whole shelf */
export const fetchLocationSubtree = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(z.number().int().positive()))
  .handler(async ({ data: locationId }) =>
    new LocationRepository().findSubtree(locationId),
  )

/** All items in a location and its sublocations, e.g. everything on a shelf */
export const fetchItemsInLocation = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(z.number().int().positive()))
  .handler(async ({ data: locationId }) =>
    new LocationRepository().findItemsInSubtree(locationId),
  )

/** The logged-in user's label sheet, the same on all their devices */
export const fetchLabelSheet = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async ({ context }) =>
    new LabelSheetRepository().find(userIdOf(context)),
  )

/** Changes the logged-in user's label sheet and returns the new one */
export const changeLabelSheet = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(labelSheetChangeSchema))
  .handler(async ({ context, data }) =>
    new LabelSheetRepository().change(userIdOf(context), data),
  )

function userIdOf(context: { userId: string | null }): string {
  // authGuardMiddleware only lets logged-in users through
  if (!context.userId) throw new Error("Label sheet without a user")
  return context.userId
}
