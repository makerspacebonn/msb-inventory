import type { Item } from "@server/app/types"
import { AppError, notFound } from "@/src/lib/errors"
import { storeImage } from "@/src/lib/imageUtils"
import { picturePaths, resolvePictures } from "@/src/lib/itemPictures"
import { withSaveRules } from "@/src/lib/itemSaveRules"
import type { ItemFormData } from "@/src/lib/itemSchema"
import { currentRequest, log } from "@/src/lib/log"
import { toPublicError } from "@/src/lib/publicError"
import { CategoryRepository } from "@/src/repositories/CategoryRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { tracked } from "@/src/repositories/tracked"

// Saving an item, the same for the app and AI assistants (AI-006). Server only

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

/**
 * Creates a new item or updates an existing one (when `id` is set), as
 * `userId`, with an entry in the changelog. `data` is checked with
 * itemSchema already
 */
export async function saveItemAs(
  data: ItemFormData,
  userId: string,
): Promise<Item> {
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
    Object.assign(item, await storePictures(pictures, beforeItem, userId))
  }

  // Categories come from the curated list; a new one typed by an editor
  // is added to it (and an existing one reused, ignoring case)
  if (item.category?.trim()) {
    item.category = await new CategoryRepository().ensure(item.category)
  }

  // The pictures are tracked as the columns they were saved to
  const items = tracked("item", userId)
  const ruled = withSaveRules(item, beforeItem)
  return beforeItem
    ? items.update(beforeItem.id, () => ruled)
    : items.create(ruled)
}
