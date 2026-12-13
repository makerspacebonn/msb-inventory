import type {
  EntityType,
  Item,
  ItemGroup,
  Location,
  SearchSynonym,
  Settings,
} from "@/src/app/types"
import type { Database } from "@/src/db"
import { reviveItemDates } from "@/src/lib/itemDates"
import type { TrackedStore } from "@/src/lib/trackedChanges"
import type { UndoStore } from "@/src/lib/undoEntityChange"
import { ItemGroupRepository } from "./ItemGroupRepository"
import { ItemRepository } from "./ItemRepository"
import { LocationRepository } from "./LocationRepository"
import { SearchSynonymRepository } from "./SearchSynonymRepository"
import { SettingsRepository } from "./SettingsRepository"

export type EntityOf = {
  item: Item
  location: Location
  itemGroup: ItemGroup
  settings: Settings
  searchSynonym: SearchSynonym
}

/** One kind of entity's storage, for changes that are recorded and undone */
export type EntityStore<T extends { id: number }> = TrackedStore<T> &
  UndoStore<T>

/**
 * The storage of each kind of entity on a database or transaction. The
 * kinds differ in how they save and in which saved values can be written
 * back when a deleted entity is restored
 */
export const entityStores: {
  [K in EntityType]: (database: Database) => EntityStore<EntityOf[K]>
} = {
  item: (database) => {
    const items = new ItemRepository(database)
    const saved = (rows: Item[] | undefined) => rows?.[0]
    return {
      entityType: "item",
      label: "Item",
      findById: (id) => items.findById(id),
      create: async (values) => {
        const created = saved(await items.upsert(values as Partial<Item>))
        if (!created) throw new Error("Inserting the item returned nothing")
        return created
      },
      // Undo writes values back from JSON snapshots, with dates as strings
      update: async (id, fields) =>
        saved(await items.upsert({ ...reviveItemDates(fields), id })),
      delete: (id) => items.delete(id),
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
      create: (values) =>
        locations.create(values as Parameters<typeof locations.create>[0]),
      update: (id, fields) => locations.update(id, fields),
      delete: (id) => locations.delete(id),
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
      // A group is created with its first members
      create: async (values) => {
        const { name, kind, memberIds } = values as Pick<
          ItemGroup,
          "name" | "kind" | "memberIds"
        >
        const created = await groups.create({ name, kind })
        if (!memberIds?.length) return created
        const withMembers = await groups.update(created.id, { memberIds })
        if (!withMembers) throw new Error("The new group is gone")
        return withMembers
      },
      update: (id, fields) => groups.update(id, fields),
      delete: (id) => groups.delete(id),
      restore: (data) => groups.restore(data as ItemGroup),
      // The snapshot holds its dates as strings
      prepareRestore: ({ createdAt, updatedAt, ...rest }) => ({
        ...rest,
        createdAt: new Date(String(createdAt)),
        updatedAt: updatedAt ? new Date(String(updatedAt)) : null,
      }),
    }
  },
  // One row that always exists: only ever changed, never made or removed
  settings: (database) => {
    const settings = new SettingsRepository(database)
    const fixed = () => {
      throw new Error("The settings are only ever changed")
    }
    return {
      entityType: "settings",
      label: "Einstellungen",
      findById: (id) => settings.findById(id),
      create: fixed,
      update: (id, fields) => settings.update(id, fields),
      delete: fixed,
      restore: fixed,
    }
  },
  searchSynonym: (database) => {
    const synonyms = new SearchSynonymRepository(database)
    return {
      entityType: "searchSynonym",
      label: "Synonymgruppe",
      findById: (id) => synonyms.findById(id),
      create: (values) => synonyms.create((values as SearchSynonym).words),
      update: (id, fields) => synonyms.update(id, fields),
      delete: (id) => synonyms.delete(id),
      restore: (data) => synonyms.restore(data as SearchSynonym),
      // The snapshot holds its dates as strings
      prepareRestore: ({ createdAt, updatedAt, ...rest }) => ({
        ...rest,
        createdAt: new Date(String(createdAt)),
        updatedAt: updatedAt ? new Date(String(updatedAt)) : null,
      }),
    }
  },
}
