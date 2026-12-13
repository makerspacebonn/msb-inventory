import type { Item, Location, ParentLocationMarker } from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import { v7 as uuidv7 } from "uuid"
import { z } from "zod"
import { db } from "@/src/db"
import { isSameValue } from "@/src/lib/changelogUtils"
import { AppError } from "@/src/lib/errors"
import { storeImage } from "@/src/lib/imageUtils"
import {
  idSchema,
  imageDataSchema,
  input,
  markerPosition,
  markerSchema,
} from "@/src/lib/input"
import { searchTextSchema } from "@/src/lib/listLimits"
import { type CurrentMarker, planMarkerUpdates } from "@/src/lib/markerUpdates"
import { checkLocationTexts } from "@/src/lib/textLimits"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"
import { recordChange } from "@/src/repositories/ChangelogRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"

export const fetchRootLocations = createServerFn().handler(async () => {
  return new LocationRepository().findRootLocations()
})

export const fetchLocationById = createServerFn()
  .validator(input(idSchema))
  .handler(async ({ data: locationId }) => {
    return new LocationRepository().findById(locationId)
  })

export const fetchLocationChain = createServerFn()
  .validator(input(idSchema))
  .handler(async ({ data: locationId }) => {
    const chain = await new LocationRepository().findChainForId(locationId)
    // Chain is returned as [current, parent, grandparent, ...root]
    // We need it as [root, ..., grandparent, parent] (without current)
    return chain.slice(1).reverse()
  })

export const fetchChildLocations = createServerFn()
  .validator(input(idSchema.optional()))
  .handler(async ({ data: parentId }) => {
    return new LocationRepository().findByParentId(parentId)
  })

// Everything needed to render one location level: the location itself,
// its full path (root → current), its sublocations and its items.
// Without a locationId (or for an unknown one) the root level is returned.
export const fetchLocationView = createServerFn()
  .validator(input(idSchema.optional()))
  .handler(async ({ data: locationId }) => {
    const locationRepo = new LocationRepository()
    // For QR code labels, which link to the app's public address
    const baseUrl = process.env.BASE_URL || ""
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
  .validator(input(searchTextSchema))
  .handler(async ({ data: query }) => {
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
  .validator(
    input(
      z.object({
        name: z.string(),
        description: z.string().optional(),
        image: imageDataSchema.optional(),
        parentId: idSchema.nullable(),
        parentLocationMarker: markerSchema.nullable(),
      }),
    ),
  )
  .handler(async ({ data, context }) => {
    checkLocationTexts(data)
    const imagePath = data.image
      ? await storeImage(data.image, "locations", context.userId)
      : undefined
    const location = await db.transaction(async (tx) => {
      const created = await new LocationRepository(tx).create({
        name: data.name.trim(),
        // An empty description is stored as "no description"
        description: data.description?.trim() || null,
        parentId: data.parentId,
        parentLocationMarker: data.parentLocationMarker,
        imagePath,
      })
      await recordChange(
        {
          entityType: "location",
          entityId: created.id,
          changeType: "create",
          userId: context.userId,
          before: null,
          after: created,
          changedFields: [
            "name",
            "parentId",
            "parentLocationMarker",
            "imagePath",
          ].filter((field) => data[field as keyof typeof data] !== undefined),
        },
        tx,
      )
      return created
    })

    return { success: true, location }
  })

export const updateLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        id: idSchema,
        name: z.string().optional(),
        description: z.string().optional(),
        image: imageDataSchema.optional(),
        parentId: idSchema.nullable().optional(),
        parentLocationMarker: markerSchema.nullable().optional(),
      }),
    ),
  )
  .handler(async ({ data, context }) => {
    checkLocationTexts(data)
    const locationRepo = new LocationRepository()
    const beforeLocation = await locationRepo.findById(data.id)

    if (!beforeLocation) {
      return { success: false, message: "Location not found" }
    }

    const name = data.name?.trim()
    if (data.name !== undefined && !name) {
      return { success: false, message: "Der Name darf nicht leer sein" }
    }
    // An empty description is stored as "no description"
    const description =
      data.description === undefined
        ? undefined
        : data.description.trim() || null

    const isMove =
      data.parentId !== undefined && data.parentId !== beforeLocation.parentId
    if (isMove && data.parentId != null) {
      // The new parent's chain must not contain the location itself,
      // otherwise the hierarchy would become a cycle
      const parentChain = await locationRepo.findChainForId(data.parentId)
      if (parentChain.length === 0) {
        return { success: false, message: "Ziel-Location existiert nicht" }
      }
      if (parentChain.some((location) => location.id === data.id)) {
        return {
          success: false,
          message:
            "Eine Location kann nicht in sich selbst oder einen ihrer Unterorte verschoben werden",
        }
      }
    }

    // Determine which fields changed
    const changedFields: string[] = []
    const updateData: Record<string, unknown> = {}

    if (name !== undefined && name !== beforeLocation.name) {
      changedFields.push("name")
      updateData.name = name
    }
    if (
      description !== undefined &&
      description !== beforeLocation.description
    ) {
      changedFields.push("description")
      updateData.description = description
    }
    if (isMove) {
      changedFields.push("parentId")
      updateData.parentId = data.parentId
    }
    if (
      data.parentLocationMarker !== undefined &&
      !isSameValue(
        data.parentLocationMarker,
        beforeLocation.parentLocationMarker,
      )
    ) {
      changedFields.push("parentLocationMarker")
      updateData.parentLocationMarker = data.parentLocationMarker
    }

    // Handle image upload
    if (data.image) {
      updateData.imagePath = await storeImage(
        data.image,
        "locations",
        context.userId,
      )
      changedFields.push("imagePath")
      // The old image file is kept, so undoing the change restores it too
    }

    if (changedFields.length === 0) {
      return { success: true, location: beforeLocation, message: "No changes" }
    }

    const updatedLocation = await db.transaction(async (tx) => {
      const updated = await new LocationRepository(tx).update(
        data.id,
        updateData,
      )
      await recordChange(
        {
          entityType: "location",
          entityId: data.id,
          changeType: "update",
          userId: context.userId,
          before: beforeLocation,
          after: updated ?? null,
          changedFields,
        },
        tx,
      )
      return updated
    })

    return { success: true, location: updatedLocation }
  })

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
      const record = (change: Parameters<typeof recordChange>[0]) =>
        recordChange({ ...change, groupId }, tx)

      const location = await locations.findById(data.locationId)
      if (!location) {
        throw new AppError("NOT_FOUND", "Location nicht gefunden")
      }

      // One after the other: a transaction has a single connection
      const children = await locations.findByParentId(data.locationId)
      const itemsHere = await items.findByLocationId(data.locationId)
      const currentChildren = new Map(children.map((c) => [c.id, c]))
      const currentItems = new Map(itemsHere.map((i) => [i.id, i]))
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
      const updated = await locations.update(data.locationId, { imagePath })
      await record({
        entityType: "location",
        entityId: data.locationId,
        changeType: "update",
        userId: context.userId,
        before: location,
        after: updated ?? null,
        changedFields: ["imagePath"],
      })

      for (const { kind, id, marker } of plan.changes) {
        const parentLocationMarker = marker as ParentLocationMarker | null
        const before =
          kind === "item" ? currentItems.get(id) : currentChildren.get(id)
        const after =
          kind === "item"
            ? (await items.upsert({ id, parentLocationMarker }))?.[0]
            : await locations.update(id, { parentLocationMarker })
        await record({
          entityType: kind,
          entityId: id,
          changeType: "update",
          userId: context.userId,
          before: before ?? null,
          after: after ?? null,
          changedFields: ["parentLocationMarker"],
        })
      }

      return { success: true, location: updated }
    })
  })

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: locationId, context }) => {
    const locationRepo = new LocationRepository()
    const location = await locationRepo.findById(locationId)

    if (!location) {
      return { success: false, message: "Location not found" }
    }

    // The image file is kept, so undoing the deletion restores it too
    const deleted = await db.transaction(async (tx) => {
      if (!(await new LocationRepository(tx).delete(locationId))) return false
      await recordChange(
        {
          entityType: "location",
          entityId: locationId,
          changeType: "delete",
          userId: context.userId,
          before: location,
          after: null,
          changedFields: Object.keys(location),
        },
        tx,
      )
      return true
    })

    return { success: deleted }
  })
