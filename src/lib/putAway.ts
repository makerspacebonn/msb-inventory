// Putting items away at the place you're at (UX-079): what an undo restores.
// Pure; the server function src/actions/itemActions.ts applies it

import { z } from "zod"
import type { ChangelogEntry, ParentLocationMarker } from "@/src/app/types"
import { markerSchema } from "./input"

export type PutAwayUndone = {
  locationId?: number | null
  parentLocationMarker?: ParentLocationMarker | null
  missingSince?: Date | null
}

// The changelog keeps only what changed, so each value may be absent
const before = z.object({
  locationId: z.number().int().positive().nullable().optional(),
  parentLocationMarker: markerSchema.nullable().optional(),
  missingSince: z.string().nullable().optional(),
})

/**
 * Taking back putting an item into `locationId`: allowed only while that is
 * the item's last change and the same person made it. Returns where it was
 * before, or null when it can't be taken back any more
 */
export function putAwayUndone(
  last:
    | Pick<ChangelogEntry, "userId" | "beforeValues" | "afterValues">
    | undefined,
  userId: string,
  locationId: number,
): PutAwayUndone | null {
  if (!last || last.userId !== userId) return null
  if (last.afterValues?.locationId !== locationId) return null
  const parsed = before.safeParse(last.beforeValues ?? {})
  if (!parsed.success) return null
  const { missingSince, ...place } = parsed.data
  return {
    ...place,
    ...(missingSince === undefined
      ? {}
      : {
          missingSince: missingSince === null ? null : new Date(missingSince),
        }),
  }
}
