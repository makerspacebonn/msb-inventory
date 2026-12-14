import { eq, sql } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import {
  CategoryTable,
  ChangelogTable,
  DeletedUserTable,
  ItemGroupMemberTable,
  ItemGroupTable,
  ItemTable,
  ItemViewTable,
  LendingTable,
  LocationTable,
  SearchCountTable,
  SearchSynonymTable,
  UserTable,
} from "../drizzle/schema"
import type { BackupTables } from "../lib/backupFormat"
import { restorableLendings } from "../lib/backupLendings"

// Stays well below Postgres' limit of 65535 bind parameters per statement
const INSERT_CHUNK_SIZE = 500

function chunk<T>(rows: T[]): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
    chunks.push(rows.slice(i, i + INSERT_CHUNK_SIZE))
  }
  return chunks
}

/** Reads and replaces the tables a backup holds (ARCH-019) */
export class BackupRepository {
  constructor(private readonly db: Database = defaultDb) {}

  /** Every row of the tables a backup holds */
  async readAll(): Promise<BackupTables> {
    const [
      users,
      deletedUsers,
      categories,
      locations,
      items,
      changelog,
      searchCounts,
      itemViews,
      itemGroups,
      itemGroupMembers,
      lendings,
      searchSynonyms,
    ] = await Promise.all([
      this.db.select().from(UserTable),
      this.db.select().from(DeletedUserTable),
      this.db.select().from(CategoryTable),
      this.db.select().from(LocationTable),
      this.db.select().from(ItemTable),
      this.db.select().from(ChangelogTable),
      this.db.select().from(SearchCountTable),
      this.db.select().from(ItemViewTable),
      this.db.select().from(ItemGroupTable),
      this.db.select().from(ItemGroupMemberTable),
      this.db.select().from(LendingTable),
      this.db.select().from(SearchSynonymTable),
    ])
    return {
      users,
      deletedUsers,
      categories,
      locations,
      items,
      changelog,
      searchCounts,
      itemViews,
      itemGroups,
      itemGroupMembers,
      lendings,
      searchSynonyms,
    }
  }

  /**
   * Replaces the inventory data with the backup's, in one transaction. Users
   * are only added; deleted accounts stay deleted
   */
  async replaceAll(
    tables: BackupTables,
  ): Promise<{ usersAdded: number; deletedUsersSkipped: number }> {
    return this.db.transaction(async (tx) => {
      const users = await addUsers(tx, tables)
      await clearInventory(tx)
      await inChunks(tables.categories, (rows) =>
        tx.insert(CategoryTable).overridingSystemValue().values(rows),
      )
      await insertLocations(tx, tables.locations)
      await inChunks(tables.items, (rows) =>
        tx.insert(ItemTable).overridingSystemValue().values(rows),
      )
      await inChunks(tables.changelog, (rows) =>
        tx.insert(ChangelogTable).overridingSystemValue().values(rows),
      )
      await inChunks(tables.itemViews ?? [], (rows) =>
        tx.insert(ItemViewTable).values(rows),
      )
      await inChunks(tables.itemGroups, (rows) =>
        tx.insert(ItemGroupTable).overridingSystemValue().values(rows),
      )
      await inChunks(tables.itemGroupMembers, (rows) =>
        tx.insert(ItemGroupMemberTable).values(rows),
      )
      await insertLendings(tx, tables.lendings)
      await replaceSearchData(tx, tables)
      await continueIds(tx)
      return users
    })
  }
}

/** Inserts rows in parts that stay below Postgres' parameter limit */
async function inChunks<T>(rows: T[], insert: (part: T[]) => Promise<unknown>) {
  for (const part of chunk(rows)) await insert(part)
}

/**
 * Users are only added, never replaced or deleted: existing users keep
 * their sessions, and the restoring admin can't lock themselves out.
 * Deleted accounts stay deleted, also those deleted on another server
 * before the backup was made there
 */
async function addUsers(
  tx: Database,
  { users, deletedUsers }: Pick<BackupTables, "users" | "deletedUsers">,
) {
  await inChunks(deletedUsers, (rows) =>
    tx.insert(DeletedUserTable).values(rows).onConflictDoNothing(),
  )
  const deletedIds = new Set(
    (await tx.select().from(DeletedUserTable)).map(({ userId }) => userId),
  )
  const restorable = users.filter(({ id }) => !deletedIds.has(id))
  let usersAdded = 0
  for (const rows of chunk(restorable)) {
    const inserted = await tx
      .insert(UserTable)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: UserTable.id })
    usersAdded += inserted.length
  }
  return { usersAdded, deletedUsersSkipped: users.length - restorable.length }
}

/** Removes what the backup replaces, children before what they point to */
async function clearInventory(tx: Database) {
  // Changelog and categories have no FKs; items reference locations
  await tx.delete(ChangelogTable)
  // Item views belong to the items being replaced
  await tx.delete(ItemViewTable)
  // Members go with their groups
  await tx.delete(ItemGroupTable)
  await tx.delete(ItemTable)
  await tx.delete(LocationTable)
  await tx.delete(CategoryTable)
}

/**
 * Locations reference their parent, which may come later in the list:
 * inserts all without parent first, then links them up
 */
async function insertLocations(
  tx: Database,
  locations: BackupTables["locations"],
) {
  await inChunks(locations, (rows) =>
    tx
      .insert(LocationTable)
      .overridingSystemValue()
      .values(rows.map((location) => ({ ...location, parentId: null }))),
  )
  for (const { id, parentId } of locations) {
    if (parentId && id) {
      await tx
        .update(LocationTable)
        .set({ parentId })
        .where(eq(LocationTable.id, id))
    }
  }
}

/** Lendings went with the items; brings back those that still can be */
async function insertLendings(
  tx: Database,
  lendings: BackupTables["lendings"],
) {
  const userIds = new Set(
    (await tx.select({ id: UserTable.id }).from(UserTable)).map(({ id }) => id),
  )
  await inChunks(restorableLendings(lendings, userIds), (rows) =>
    tx.insert(LendingTable).overridingSystemValue().values(rows),
  )
}

/** Older backups have no synonyms (UX-062) or search counts: the current ones stay then */
async function replaceSearchData(
  tx: Database,
  { searchSynonyms, searchCounts }: BackupTables,
) {
  if (searchSynonyms) {
    await tx.delete(SearchSynonymTable)
    await inChunks(searchSynonyms, (rows) =>
      tx.insert(SearchSynonymTable).overridingSystemValue().values(rows),
    )
  }
  if (searchCounts) {
    await tx.delete(SearchCountTable)
    await inChunks(searchCounts, (rows) =>
      tx.insert(SearchCountTable).values(rows),
    )
  }
}

const ID_TABLES = [
  "categories",
  "locations",
  "items",
  "changelog",
  "item_groups",
  "lendings",
  "search_synonyms",
]

/** New rows get ids after the highest restored one */
async function continueIds(tx: Database) {
  for (const table of ID_TABLES) {
    await tx.execute(
      sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.identifier(table)}), 0) + 1, false)`,
    )
  }
}
