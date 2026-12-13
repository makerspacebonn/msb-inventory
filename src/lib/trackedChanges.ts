import type { EntityType } from "@/src/app/types"
import { diffFields } from "./changelogUtils"
import { notFound } from "./errors"
import type { RecordedChange } from "./undoEntityChange"

type Fields = Record<string, unknown>

/**
 * What recording a change needs from the storage of one kind of entity.
 * Writes and records go through the same transaction, which the caller
 * opens (see `src/repositories/tracked.ts`)
 */
export type TrackedStore<T extends { id: number }> = {
  entityType: EntityType
  /** Name of the entity kind in messages, e.g. "Item" */
  label: "Item" | "Location" | "Gruppe" | "Einstellungen" | "Synonymgruppe"
  findById(id: number): Promise<T | null | undefined>
  create(values: Fields): Promise<T>
  update(id: number, fields: Fields): Promise<T | null | undefined>
  delete(id: number): Promise<unknown>
}

export type TrackingContext = {
  userId: string | null
  /** Writes the changelog entry */
  record: (change: RecordedChange) => Promise<unknown>
}

/** Creates an entity and records the values it was given */
export async function createTracked<T extends { id: number }>(
  store: TrackedStore<T>,
  values: Fields,
  { userId, record }: TrackingContext,
): Promise<T> {
  const created = await store.create(values)
  await record({
    entityType: store.entityType,
    entityId: created.id,
    changeType: "create",
    userId,
    before: null,
    after: created,
    changedFields: Object.keys(values).filter((k) => values[k] !== undefined),
  })
  return created
}

/**
 * Changes an entity and records the fields whose values changed. `change`
 * gets the entity as it is and returns the fields to write, or null to
 * leave it as it is. Returns the entity after the change
 */
export async function updateTracked<T extends { id: number }>(
  store: TrackedStore<T>,
  id: number,
  change: (before: T) => Fields | null,
  { userId, record }: TrackingContext,
): Promise<T> {
  const before = await store.findById(id)
  if (!before) throw notFound(store.label)
  const fields = change(before)
  if (!fields) return before
  const after = await store.update(id, fields)
  if (!after) throw notFound(store.label)
  const changedFields = diffFields(before, after, Object.keys(fields))
  if (changedFields.length > 0) {
    await record({
      entityType: store.entityType,
      entityId: id,
      changeType: "update",
      userId,
      before,
      after,
      changedFields,
    })
  }
  return after
}

/** Deletes an entity and records everything it had. Returns it as it was */
export async function deleteTracked<T extends { id: number }>(
  store: TrackedStore<T>,
  id: number,
  { userId, record }: TrackingContext,
): Promise<T> {
  const before = await store.findById(id)
  if (!before) throw notFound(store.label)
  await store.delete(id)
  await record({
    entityType: store.entityType,
    entityId: id,
    changeType: "delete",
    userId,
    before,
    after: null,
    changedFields: Object.keys(before),
  })
  return before
}
