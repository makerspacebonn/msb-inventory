import type { EntityType } from "@/src/app/types"
import { type Database, db } from "@/src/db"
import {
  createTracked,
  deleteTracked,
  type TrackedStore,
  updateTracked,
} from "@/src/lib/trackedChanges"
import { recordChange } from "./ChangelogRepository"
import { type EntityOf, entityStores } from "./entityStores"

type Fields = Record<string, unknown>

/**
 * Changes of one kind of entity in a transaction, each recorded in the
 * changelog in the same transaction. Changes made together share a
 * `groupId`, so undoing one of them undoes them all
 */
export function trackedIn<K extends EntityType>(
  tx: Database,
  entityType: K,
  userId: string | null,
  groupId: string | null = null,
) {
  const store: TrackedStore<EntityOf[K]> = entityStores[entityType](tx)
  const context = {
    userId,
    record: (change: Parameters<typeof recordChange>[0]) =>
      recordChange({ ...change, groupId }, tx),
  }
  return {
    create: (values: Fields) => createTracked(store, values, context),
    update: (id: number, change: (before: EntityOf[K]) => Fields | null) =>
      updateTracked(store, id, change, context),
    delete: (id: number) => deleteTracked(store, id, context),
  }
}

/** One change of one entity, written with its changelog entry or not at all */
export function tracked<K extends EntityType>(
  entityType: K,
  userId: string | null,
) {
  const run = <R>(
    step: (changes: ReturnType<typeof trackedIn<K>>) => Promise<R>,
  ) => db.transaction((tx) => step(trackedIn(tx, entityType, userId)))
  return {
    create: (values: Fields) => run((changes) => changes.create(values)),
    update: (id: number, change: (before: EntityOf[K]) => Fields | null) =>
      run((changes) => changes.update(id, change)),
    delete: (id: number) => run((changes) => changes.delete(id)),
  }
}
