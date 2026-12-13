import { createServerFn } from "@tanstack/react-start"
import { v7 as uuidv7 } from "uuid"
import type {
  ChangelogEntry,
  ChangelogEntryWithUser,
  EntityType,
  ItemGroup,
  PaginatedResult,
  UndoResult,
} from "@/src/app/types"
import { type Database, db } from "@/src/db"
import { AppError } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { reviveItemDates } from "@/src/lib/itemDates"
import { pageSchema } from "@/src/lib/listLimits"
import { type UndoStore, undoEntries } from "@/src/lib/undoEntityChange"
import {
  adminGuardMiddleware,
  authGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import {
  ChangelogRepository,
  recordChange,
} from "@/src/repositories/ChangelogRepository"
import { ItemGroupRepository } from "@/src/repositories/ItemGroupRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LocationRepository } from "@/src/repositories/LocationRepository"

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
    throw new AppError("NOT_FOUND", "Changelog-Eintrag nicht gefunden")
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
        (entityType) => undoStores[entityType]?.(tx),
        {
          userId: context.userId,
          record: (change) => recordChange({ ...change, groupId }, tx),
        },
      ),
    )
    return { kind: "undone", ...result }
  })

const undoStores: Record<
  EntityType,
  (database: Database) => UndoStore<{ id: number }>
> = {
  item: (database) => {
    const items = new ItemRepository(database)
    return {
      entityType: "item",
      label: "Item",
      findById: (id) => items.findById(id),
      delete: (id) => items.delete(id),
      update: async (id, fields) =>
        (await items.upsert({ ...reviveItemDates(fields), id }))?.[0],
      restore: (data) =>
        items.restore(data as Parameters<typeof items.restore>[0]),
      // Search fields are generated, and updatedAt is set on saving
      prepareRestore: ({ searchVector, searchableText, updatedAt, ...rest }) =>
        reviveItemDates(rest),
    }
  },
  location: (database) => {
    const locations = new LocationRepository(database)
    return {
      entityType: "location",
      label: "Location",
      findById: (id) => locations.findById(id),
      delete: (id) => locations.delete(id),
      update: (id, fields) => locations.update(id, fields),
      restore: (data) =>
        locations.restore(data as Parameters<typeof locations.restore>[0]),
    }
  },
  itemGroup: (database) => {
    const groups = new ItemGroupRepository(database)
    return {
      entityType: "itemGroup",
      label: "Gruppe",
      findById: (id) => groups.findById(id),
      delete: (id) => groups.delete(id),
      update: (id, fields) => groups.update(id, fields),
      restore: (data) => groups.restore(data as ItemGroup),
      // The snapshot holds its dates as strings
      prepareRestore: ({ createdAt, updatedAt, ...rest }) => ({
        ...rest,
        createdAt: new Date(String(createdAt)),
        updatedAt: updatedAt ? new Date(String(updatedAt)) : null,
      }),
    }
  },
}
