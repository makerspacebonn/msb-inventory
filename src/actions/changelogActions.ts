import { createServerFn } from "@tanstack/react-start"
import { v7 as uuidv7 } from "uuid"
import type {
  ChangelogEntry,
  ChangelogEntryWithUser,
  PaginatedResult,
  UndoResult,
} from "@/src/app/types"
import { db } from "@/src/db"
import { notFound } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { pageSchema } from "@/src/lib/listLimits"
import { undoEntries } from "@/src/lib/undoEntityChange"
import {
  adminGuardMiddleware,
  authGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import {
  ChangelogRepository,
  recordChange,
} from "@/src/repositories/ChangelogRepository"
import { entityStores } from "@/src/repositories/entityStores"

export const fetchChangelogPaginated = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(pageSchema(50)))
  .handler(
    async ({ data }): Promise<PaginatedResult<ChangelogEntryWithUser>> => {
      return new ChangelogRepository().findPaginated(data.page, data.pageSize)
    },
  )

export const fetchChangelogEntry = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: changelogId }): Promise<ChangelogEntry | null> => {
    return (await new ChangelogRepository().findById(changelogId)) ?? null
  })

/**
 * What undoing an entry would touch: the entry and everything undone with
 * it. A newer change to any of them blocks the whole undo
 */
async function loadUndoTarget(changelogId: number) {
  const changelog = new ChangelogRepository()
  const entry = await changelog.findById(changelogId)
  if (!entry) {
    throw notFound("Changelog-Eintrag")
  }

  const entries = await changelog.findWithGroup(entry)
  for (const member of entries) {
    const conflict = await changelog.findConflictingChanges(
      member.id,
      member.entityType,
      member.entityId,
      member.changedFields || [],
    )
    if (conflict) return { entries, conflict }
  }
  return { entries, conflict: null }
}

/**
 * A newer change to the entry blocks undoing it: an expected outcome the
 * page shows next to that change, so a result and not an error
 */
type Blocked = { kind: "blocked"; conflictId: number; message: string }
export type UndoCheck = { kind: "possible" } | Blocked
export type UndoOutcome = ({ kind: "undone" } & UndoResult) | Blocked

const blocked = (conflictId: number): Blocked => ({
  kind: "blocked",
  conflictId,
  message: "Rückgängig nicht möglich: Es gibt eine neuere Änderung",
})

export const checkUndoConflict = createServerFn()
  .middleware([adminGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: changelogId }): Promise<UndoCheck> => {
    const { conflict } = await loadUndoTarget(changelogId)
    return conflict ? blocked(conflict.id) : { kind: "possible" }
  })

export const undoChange = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(idSchema))
  .handler(async ({ data: changelogId, context }): Promise<UndoOutcome> => {
    const target = await loadUndoTarget(changelogId)
    if (target.conflict) return blocked(target.conflict.id)

    // The undo is one action too, so it can be undone as a whole again
    const groupId = target.entries.length > 1 ? uuidv7() : null

    // A failure throws, which rolls back everything undone so far
    const result = await db.transaction((tx) =>
      undoEntries(
        target.entries,
        (entityType) => entityStores[entityType]?.(tx),
        {
          userId: context.userId,
          record: (change) => recordChange({ ...change, groupId }, tx),
        },
      ),
    )
    return { kind: "undone", ...result }
  })
