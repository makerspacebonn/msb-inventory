// The markers on a location's image, when the image is replaced: which
// there are now, and which of them move

import {
  type CurrentMarker,
  type MarkerOwner,
  type MarkerPlan,
  type MarkerPosition,
  type MarkerUpdate,
  planMarkerUpdates,
} from "./markerUpdates"

/** A sublocation or item, maybe with a marker on its location's image */
export type Marked = {
  id: number
  parentLocationMarker?: MarkerPosition | null
}

function markersOf(
  kind: MarkerOwner["kind"],
  entries: Marked[],
): CurrentMarker[] {
  return entries.flatMap(({ id, parentLocationMarker }): CurrentMarker[] =>
    parentLocationMarker ? [{ kind, id, marker: parentLocationMarker }] : [],
  )
}

/** The markers on a location's image now: its sublocations', then items' */
export function markersOnImage(
  sublocations: Marked[],
  items: Marked[],
): CurrentMarker[] {
  return [...markersOf("location", sublocations), ...markersOf("item", items)]
}

/** The markers that change with the new image, checked against those now */
export function planImageMarkers(
  sublocations: Marked[],
  items: Marked[],
  updates: MarkerUpdate[],
): MarkerPlan {
  return planMarkerUpdates(markersOnImage(sublocations, items), updates)
}
