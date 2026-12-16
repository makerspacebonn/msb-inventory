import type { Location, ParentLocationMarker } from "@/src/app/types"

/** What the location page edits (UX-080) */
export type LocationDraft = {
  name: string
  description: string
  /** root → parent, empty at the top level */
  parentPath: Pick<Location, "id">[]
  marker: ParentLocationMarker | null
  /** A new photo, as image data */
  image: string | null
}

/** Whether leaving would drop something the user entered */
export function hasChanges(before: LocationDraft, now: LocationDraft) {
  return (
    now.name !== before.name ||
    now.description !== before.description ||
    now.image !== before.image ||
    now.parentPath.at(-1)?.id !== before.parentPath.at(-1)?.id ||
    !sameMarker(now.marker, before.marker)
  )
}

function sameMarker(
  a: ParentLocationMarker | null,
  b: ParentLocationMarker | null,
) {
  return a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y)
}
