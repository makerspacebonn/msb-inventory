import type { Item, Location } from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import { v7 as uuidv7 } from "uuid"
import { z } from "zod"
import { type Database, db } from "@/src/db"
import { byName } from "@/src/lib/byName"
import { AppError, notFound } from "@/src/lib/errors"
import { locationsNeedLogin } from "@/src/lib/hiddenLocations"
import { storeImage } from "@/src/lib/imageUtils"
import { idSchema, input, markerPosition } from "@/src/lib/input"
import { searchTextSchema } from "@/src/lib/listLimits"
import { planImageMarkers } from "@/src/lib/locationImageMarkers"
import {
  createLocationAs,
  locationChangeSchema,
  newLocationSchema,
  updateLocationAs,
} from "@/src/lib/locationWrites"
import type { MarkerPlan, MarkerUpdate } from "@/src/lib/markerUpdates"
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
// Without a locationId (or for an unknown one) the root level is returned;
// `unknown` says an id was asked for that doesn't exist (any more), e.g. on
// an old label (UX-075)
export const fetchLocationView = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(idSchema.optional()))
  .handler(async ({ data: locationId, context }) => {
    requireLocationAccess(context)
    const locationRepo = new LocationRepository()
    // For QR code labels, which link to the app's public address
    const { baseUrl } = serverConfig()
    const rootView = async (unknown = false) => ({
      baseUrl,
      unknown,
      currentLocation: null,
      locationPath: [] as Location[],
      childLocations: byName(await locationRepo.findRootLocations()),
      contents: await locationRepo.contentsOfChildren(null),
      items: [] as Item[],
    })

    if (locationId === undefined) return rootView()

    const currentLocation = await locationRepo.findById(locationId)
    if (!currentLocation) return rootView(true)

    const [locationChain, childLocations, contents, items] = await Promise.all([
      locationRepo.findChainForId(locationId),
      locationRepo.findByParentId(locationId),
      locationRepo.contentsOfChildren(locationId),
      new ItemRepository().findByLocationId(locationId),
    ])

    return {
      baseUrl,
      unknown: false,
      currentLocation,
      locationPath: locationChain.reverse(),
      // Sorted, so the markers' numbers stay the same (UX-077, UX-078)
      childLocations: byName(childLocations),
      contents,
      items: byName(items),
    }
  })

export const searchLocations = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(searchTextSchema))
  .handler(async ({ data: query, context }) => {
    requireLocationAccess(context)
    if (!query.trim()) return []
    const found = await new LocationRepository().searchWithPaths(query)
    return found.map(({ parentNames, ...location }) => ({
      ...location,
      path: [...parentNames, location.name].join(" → "),
    }))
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
      const { sublocations, itemsHere } = await loadMarkedEntries(
        tx,
        data.locationId,
      )
      const changes = checkedMarkerChanges(
        planImageMarkers(sublocations, itemsHere, data.markers),
      )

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
      await saveMarkerChanges(tx, changes, context.userId, groupId)

      return updated
    })
  })

/** A location's sublocations and items, which may have markers on its image */
async function loadMarkedEntries(tx: Database, locationId: number) {
  const locations = new LocationRepository(tx)
  const location = await locations.findById(locationId)
  if (!location) {
    throw notFound("Ort")
  }
  // One after the other: a transaction has a single connection
  const sublocations = await locations.findByParentId(locationId)
  const itemsHere = await new ItemRepository(tx).findByLocationId(locationId)
  return { sublocations, itemsHere }
}

/** The changes to save; none if someone changed the markers meanwhile */
function checkedMarkerChanges(plan: MarkerPlan): MarkerUpdate[] {
  if (!plan.ok) {
    throw new AppError(
      "INVALID_INPUT",
      "Die Marker wurden inzwischen geändert. Bitte lade die Seite neu.",
    )
  }
  return plan.changes
}

/** Each moved or removed marker, in the same changelog group as the image */
async function saveMarkerChanges(
  tx: Database,
  changes: MarkerUpdate[],
  userId: string,
  groupId: string,
): Promise<void> {
  for (const { kind, id, marker } of changes) {
    await trackedIn(tx, kind, userId, groupId).update(id, () => ({
      parentLocationMarker: marker,
    }))
  }
}

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: locationId, context }) => {
    // The image file is kept, so undoing the deletion restores it too
    await tracked("location", context.userId).delete(locationId)
  })
