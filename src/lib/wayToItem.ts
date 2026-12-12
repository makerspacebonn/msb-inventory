/** A point in a photo, in percent */
type Marker = { x: number; y: number }

type Place = {
  id: number
  name: string
  imagePath: string | null
  parentLocationMarker?: Marker | null
}

/** One step of the way: a location, and where in its photo the next is */
export type WayStep<P extends Place> = {
  location: P
  /** Where the next step (or the item, in the last) is in this photo */
  marker: Marker | null
  /** What the marker shows */
  next: string
}

/**
 * The way to an item from the outside in (UX-046). `chain` starts with the
 * innermost location, as the item page gets it; each location's marker is
 * stored on the location inside it, the last one's on the item
 */
export function wayToItem<P extends Place>(
  chain: P[],
  item: { name: string; parentLocationMarker?: Marker | null },
): WayStep<P>[] {
  const outsideIn = [...chain].reverse()
  return outsideIn.map((location, i) => {
    const inside = outsideIn[i + 1]
    return inside
      ? {
          location,
          marker: inside.parentLocationMarker ?? null,
          next: inside.name,
        }
      : {
          location,
          marker: item.parentLocationMarker ?? null,
          next: item.name,
        }
  })
}
