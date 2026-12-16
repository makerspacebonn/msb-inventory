import type { Item, Location } from "@server/app/types"
import { serverConfig } from "@/src/lib/serverConfig"
import { LocationRepository } from "@/src/repositories/LocationRepository"

// Items and locations as an AI assistant reads them (AI-006)

/** Where things are, as the app shows it: "Werkstatt → Werkbank 1" */
async function pathOf(locationId: number | null | undefined) {
  if (!locationId) return null
  const chain = await new LocationRepository().findChainForId(locationId)
  return chain
    .reverse()
    .map((location) => location.name)
    .join(" → ")
}

/** An item with all its details, where it is and its page in the app */
export async function itemView(item: Item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    tags: item.tags ?? [],
    manufacturer: item.manufacturer,
    model: item.model,
    consumable: item.consumable,
    lendable: item.lendable,
    locationId: item.locationId,
    locationPath: await pathOf(item.locationId),
    links: item.links ?? [],
    properties: item.properties,
    morestuff: item.morestuff,
    missingSince: item.missingSince,
    url: `${serverConfig().baseUrl}/i/${item.id}`,
  }
}

/** Locations with their paths and pages in the app, in two queries */
export async function locationViews(locations: Location[]) {
  const paths = await new LocationRepository().findPaths(
    locations.map((location) => location.id),
  )
  return locations.map((location) => ({
    id: location.id,
    name: location.name,
    description: location.description,
    parentId: location.parentId ?? null,
    path: [...(paths.get(location.id) ?? []), location.name].join(" → "),
    url: `${serverConfig().baseUrl}/locations?id=${location.id}`,
  }))
}

/** A location with its path and its page in the app */
export async function locationView(location: Location) {
  const [view] = await locationViews([location])
  return view
}
