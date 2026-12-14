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
    const {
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
    } = tables
    return this.db.transaction(async (tx) => {
      // Users are only added, never replaced or deleted: existing users keep
      // their sessions, and the restoring admin can't lock themselves out
      // Deleted accounts stay deleted, also those deleted on another server
      // before the backup was made there
      for (const rows of chunk(deletedUsers)) {
        await tx.insert(DeletedUserTable).values(rows).onConflictDoNothing()
      }
      const deletedIds = new Set(
        (await tx.select().from(DeletedUserTable)).map(({ userId }) => userId),
      )
      const restorable = users.filter(({ id }) => !deletedIds.has(id))
      let added = 0
      for (const rows of chunk(restorable)) {
        const inserted = await tx
          .insert(UserTable)
          .values(rows)
          .onConflictDoNothing()
          .returning({ id: UserTable.id })
        added += inserted.length
      }

      // Changelog and categories have no FKs; items reference locations
      await tx.delete(ChangelogTable)
      // Item views belong to the items being replaced
      await tx.delete(ItemViewTable)
      // Members go with their groups
      await tx.delete(ItemGroupTable)
      await tx.delete(ItemTable)
      await tx.delete(LocationTable)
      await tx.delete(CategoryTable)

      for (const rows of chunk(categories)) {
        await tx.insert(CategoryTable).overridingSystemValue().values(rows)
      }

      // Locations reference their parent, which may come later in the list:
      // insert all without parent first, then link them up
      for (const rows of chunk(locations)) {
        await tx
          .insert(LocationTable)
          .overridingSystemValue()
          .values(rows.map((loc) => ({ ...loc, parentId: null })))
      }
      for (const loc of locations) {
        if (loc.parentId && loc.id) {
          await tx
            .update(LocationTable)
            .set({ parentId: loc.parentId })
            .where(eq(LocationTable.id, loc.id))
        }
      }

      for (const rows of chunk(items)) {
        await tx.insert(ItemTable).overridingSystemValue().values(rows)
      }
      for (const rows of chunk(changelog)) {
        await tx.insert(ChangelogTable).overridingSystemValue().values(rows)
      }

      for (const rows of chunk(itemViews ?? [])) {
        await tx.insert(ItemViewTable).values(rows)
      }

      for (const rows of chunk(itemGroups)) {
        await tx.insert(ItemGroupTable).overridingSystemValue().values(rows)
      }
      for (const rows of chunk(itemGroupMembers)) {
        await tx.insert(ItemGroupMemberTable).values(rows)
      }

      // Lendings went with the items. Those of accounts that were deleted
      // can't come back: their borrower is gone. External ones (LEND-005)
      // stay, without who recorded them if that account is gone
      const userIds = new Set(
        (await tx.select({ id: UserTable.id }).from(UserTable)).map(
          ({ id }) => id,
        ),
      )
      const known = (id: string | null | undefined) =>
        id != null && userIds.has(id)
      const borrowed = lendings
        .filter(({ userId }) => userId == null || known(userId))
        .map((lending) => ({
          ...lending,
          recordedBy: known(lending.recordedBy) ? lending.recordedBy : null,
        }))
      for (const rows of chunk(borrowed)) {
        await tx.insert(LendingTable).overridingSystemValue().values(rows)
      }

      // Older backups have no synonyms (UX-062): the current ones stay
      if (searchSynonyms) {
        await tx.delete(SearchSynonymTable)
        for (const rows of chunk(searchSynonyms)) {
          await tx
            .insert(SearchSynonymTable)
            .overridingSystemValue()
            .values(rows)
        }
      }

      // Older backups have no search counts: the current ones stay
      if (searchCounts) {
        await tx.delete(SearchCountTable)
        for (const rows of chunk(searchCounts)) {
          await tx.insert(SearchCountTable).values(rows)
        }
      }

      // Continue ids after the highest restored one
      for (const table of [
        "categories",
        "locations",
        "items",
        "changelog",
        "item_groups",
        "lendings",
        "search_synonyms",
      ]) {
        await tx.execute(
          sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.identifier(table)}), 0) + 1, false)`,
        )
      }

      return {
        usersAdded: added,
        deletedUsersSkipped: users.length - restorable.length,
      }
    })
  }
}
