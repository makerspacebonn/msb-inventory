import type { Item, Location, ParentLocationMarker } from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import { v7 as uuidv7 } from "uuid"
import { z } from "zod"
import { db } from "@/src/db"
import { AppError, notFound } from "@/src/lib/errors"
import { locationsNeedLogin } from "@/src/lib/hiddenLocations"
import { storeImage } from "@/src/lib/imageUtils"
import { idSchema, input, markerPosition } from "@/src/lib/input"
import { searchTextSchema } from "@/src/lib/listLimits"
import {
  createLocationAs,
  locationChangeSchema,
  newLocationSchema,
  updateLocationAs,
} from "@/src/lib/locationWrites"
import { type CurrentMarker, planMarkerUpdates } from "@/src/lib/markerUpdates"
import { serverConfig } from "@/src/lib/serverConfig"
import {
  authGuardMiddleware,
  locationAccessMiddleware,
} from "@/src/middleware/authMiddleware"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"
import { tracked, trackedIn } from "@/src/repositories/tracked"

/** Visitors may be kept from seeing locations (PRIV-009) */
function requireLocationAccess({ seesLocations }: { seesLocations: boolean }) {
  if (!seesLocations) throw locationsNeedLogin()
}

export const fetchLocationById = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: locationId, context }) => {
    requireLocationAccess(context)
    return new LocationRepository().findById(locationId)
  })

// Everything needed to render one location level: the location itself,
// its full path (root → current), its sublocations and its items.
// Without a locationId (or for an unknown one) the root level is returned.
export const fetchLocationView = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(idSchema.optional()))
  .handler(async ({ data: locationId, context }) => {
    requireLocationAccess(context)
    const locationRepo = new LocationRepository()
    // For QR code labels, which link to the app's public address
    const { baseUrl } = serverConfig()
    const rootView = async () => ({
      baseUrl,
      currentLocation: null,
      locationPath: [] as Location[],
      childLocations: await locationRepo.findRootLocations(),
      items: [] as Item[],
    })

    if (locationId === undefined) return rootView()

    const currentLocation = await locationRepo.findById(locationId)
    if (!currentLocation) return rootView()

    const [locationChain, childLocations, items] = await Promise.all([
      locationRepo.findChainForId(locationId),
      locationRepo.findByParentId(locationId),
      new ItemRepository().findByLocationId(locationId),
    ])

    return {
      baseUrl,
      currentLocation,
      locationPath: locationChain.reverse(),
      childLocations,
      items,
    }
  })

export const searchLocations = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query, context }) => {
    requireLocationAccess(context)
    if (!query.trim()) return []
    const repo = new LocationRepository()
    const locations = await repo.search(query)
    // Get the path for each location
    const locationsWithPath = await Promise.all(
      locations.map(async (location) => {
        const chain = await repo.findChainForId(location.id)
        // Chain is [current, parent, grandparent, ...root], we want path as string
        const path = chain
          .reverse()
          .map((l) => l.name)
          .join(" → ")
        return { ...location, path }
      }),
    )
    return locationsWithPath
  })

export const createLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(newLocationSchema))
  .handler(async ({ data, context }) => createLocationAs(data, context.userId))

export const updateLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(locationChangeSchema))
  .handler(async ({ data, context }) => updateLocationAs(data, context.userId))

/**
 * Replaces a location's image and moves the markers on it, as one action:
 * either everything is saved or nothing, and undoing any of the changelog
 * entries undoes them all. The old image file is kept for that
 */
export const replaceLocationImage = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        locationId: idSchema,
        image: z.string().startsWith("data:image/"),
        markers: z.array(
          z.object({
            kind: z.enum(["item", "location"]),
            id: idSchema,
            marker: markerPosition.nullable(),
          }),
        ),
      }),
    ),
  )
  .handler(async ({ data, context }) => {
    const groupId = uuidv7()

    return db.transaction(async (tx) => {
      const locations = new LocationRepository(tx)
      const items = new ItemRepository(tx)

      const location = await locations.findById(data.locationId)
      if (!location) {
        throw notFound("Location")
      }

      // One after the other: a transaction has a single connection
      const children = await locations.findByParentId(data.locationId)
      const itemsHere = await items.findByLocationId(data.locationId)
      const current: CurrentMarker[] = [
        ...children.flatMap((child): CurrentMarker[] =>
          child.parentLocationMarker
            ? [
                {
                  kind: "location",
                  id: child.id,
                  marker: child.parentLocationMarker,
                },
              ]
            : [],
        ),
        ...itemsHere.flatMap((item): CurrentMarker[] =>
          item.parentLocationMarker
            ? [{ kind: "item", id: item.id, marker: item.parentLocationMarker }]
            : [],
        ),
      ]

      const plan = planMarkerUpdates(current, data.markers)
      if (!plan.ok) {
        throw new AppError(
          "INVALID_INPUT",
          "Die Marker wurden inzwischen geändert. Bitte lade die Seite neu.",
        )
      }

      // Only after the checks, so a rejected request leaves no file behind
      const imagePath = await storeImage(
        data.image,
        "locations",
        context.userId,
      )
      const updated = await trackedIn(
        tx,
        "location",
        context.userId,
        groupId,
      ).update(data.locationId, () => ({ imagePath }))

      for (const { kind, id, marker } of plan.changes) {
        const parentLocationMarker = marker as ParentLocationMarker | null
        await trackedIn(tx, kind, context.userId, groupId).update(id, () => ({
          parentLocationMarker,
        }))
      }

      return updated
    })
  })

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: locationId, context }) => {
    // The image file is kept, so undoing the deletion restores it too
    await tracked("location", context.userId).delete(locationId)
  })
