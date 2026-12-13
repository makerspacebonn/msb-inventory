import { z } from "zod"
import { AppError, LOCATION_CYCLE_MESSAGE, notFound } from "@/src/lib/errors"
import { storeImage } from "@/src/lib/imageUtils"
import { idSchema, imageDataSchema, markerSchema } from "@/src/lib/input"
import { checkLocationTexts } from "@/src/lib/textLimits"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { tracked } from "@/src/repositories/tracked"

// Creating and changing locations, the same for the app and AI assistants
// (AI-006). Server only

export const newLocationSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  image: imageDataSchema.optional(),
  parentId: idSchema.nullable(),
  parentLocationMarker: markerSchema.nullable(),
})

export const locationChangeSchema = z.object({
  id: idSchema,
  name: z.string().optional(),
  description: z.string().optional(),
  image: imageDataSchema.optional(),
  parentId: idSchema.nullable().optional(),
  parentLocationMarker: markerSchema.nullable().optional(),
})

/** The name without spaces around it; a name of only spaces is refused */
function nameOrRefuse(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new AppError("INVALID_INPUT", "Der Name darf nicht leer sein")
  }
  return trimmed
}

/** Creates a location as `userId`, with an entry in the changelog */
export async function createLocationAs(
  data: z.infer<typeof newLocationSchema>,
  userId: string,
) {
  checkLocationTexts(data)
  const name = nameOrRefuse(data.name)
  const imagePath = data.image
    ? await storeImage(data.image, "locations", userId)
    : undefined
  return tracked("location", userId).create({
    name,
    // An empty description is stored as "no description"
    description: data.description?.trim() || null,
    parentId: data.parentId,
    parentLocationMarker: data.parentLocationMarker,
    imagePath,
  })
}

/**
 * Changes what was sent of a location as `userId`, with an entry in the
 * changelog; a move into its own sublocations is refused
 */
export async function updateLocationAs(
  data: z.infer<typeof locationChangeSchema>,
  userId: string,
) {
  checkLocationTexts(data)
  const locationRepo = new LocationRepository()
  const beforeLocation = await locationRepo.findById(data.id)

  if (!beforeLocation) throw notFound("Location")

  const name = data.name === undefined ? undefined : nameOrRefuse(data.name)
  // An empty description is stored as "no description"
  const description =
    data.description === undefined ? undefined : data.description.trim() || null

  const isMove =
    data.parentId !== undefined && data.parentId !== beforeLocation.parentId
  if (isMove && data.parentId != null) {
    // The new parent's chain must not contain the location itself,
    // otherwise the hierarchy would become a cycle
    const parentChain = await locationRepo.findChainForId(data.parentId)
    if (parentChain.length === 0) {
      throw new AppError("NOT_FOUND", "Ziel-Location existiert nicht")
    }
    if (parentChain.some((location) => location.id === data.id)) {
      throw new AppError("INVALID_INPUT", LOCATION_CYCLE_MESSAGE)
    }
  }

  // The old image file is kept, so undoing the change restores it too
  const imagePath = data.image
    ? await storeImage(data.image, "locations", userId)
    : undefined
  // Only what was sent; the changelog lists what really changed
  const fields = Object.fromEntries(
    Object.entries({
      name,
      description,
      parentId: data.parentId,
      parentLocationMarker: data.parentLocationMarker,
      imagePath,
    }).filter(([, value]) => value !== undefined),
  )
  return tracked("location", userId).update(data.id, () => fields)
}
