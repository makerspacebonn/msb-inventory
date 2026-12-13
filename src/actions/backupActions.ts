import fs from "node:fs"
import path from "node:path"
import { createServerFn } from "@tanstack/react-start"
import { eq, sql } from "drizzle-orm"
import z from "zod/v4"
import { AppError, notFound } from "@/src/lib/errors"
import { input } from "@/src/lib/input"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
import { db } from "../db"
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
import {
  extractBackupImages,
  readBackupDatabase,
  writeBackupArchive,
} from "../lib/backupArchive"
import { backupsDir, keepDuring } from "../lib/backupCleanup"
import {
  BACKUP_FORMAT_VERSION,
  type BackupData,
  parseBackupData,
} from "../lib/backupFormat"
import { backupDate } from "../lib/backupRetention"
import { IMAGE_FOLDERS } from "../lib/imageUrls"
import { LongTasks } from "../lib/longTasks"
import { resolveInside } from "../lib/safePath"
import { savedFolder } from "../lib/serverConfig"

const imageFolders = () =>
  IMAGE_FOLDERS.map((name) => ({ name, dir: savedFolder(name) }))

export interface BackupInfo {
  filename: string
  size: number
  sizeFormatted: string
  createdAt: Date
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function createBackup(): Promise<BackupInfo> {
  // Ensure backups directory exists
  if (!fs.existsSync(backupsDir())) {
    fs.mkdirSync(backupsDir(), { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const backupName = `backup-${timestamp}`
  const zipPath = path.join(backupsDir(), `${backupName}.zip`)

  // Export database tables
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
    db.select().from(UserTable),
    db.select().from(DeletedUserTable),
    db.select().from(CategoryTable),
    db.select().from(LocationTable),
    db.select().from(ItemTable),
    db.select().from(ChangelogTable),
    db.select().from(SearchCountTable),
    db.select().from(ItemViewTable),
    db.select().from(ItemGroupTable),
    db.select().from(ItemGroupMemberTable),
    db.select().from(LendingTable),
    db.select().from(SearchSynonymTable),
  ])

  const databaseExport: BackupData = {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tables: {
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
    },
  }

  // Streams the images from disk into the zip, so the backup size isn't
  // limited by the server's memory
  await writeBackupArchive(
    zipPath,
    JSON.stringify(databaseExport, null, 2),
    imageFolders(),
  )

  // Get file size
  const stats = fs.statSync(zipPath)

  return {
    filename: `${backupName}.zip`,
    size: stats.size,
    sizeFormatted: formatBytes(stats.size),
    createdAt: backupDate(`${backupName}.zip`) ?? stats.mtime,
  }
}

// Both take longer the more photos there are
const backupTasks = new LongTasks<BackupInfo>()
const restoreTasks = new LongTasks<RestoreResult>()

const taskIdSchema = z.uuid()

/** Starts a backup; `checkBackup` has its result. One at a time */
export const startBackup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .handler(async () => backupTasks.start("backup", createBackup))

export const checkBackup = createServerFn()
  .middleware([adminGuardMiddleware])
  .validator(input(taskIdSchema))
  .handler(({ data: taskId }) => backupTasks.check(taskId))

export const listBackups = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(async (): Promise<BackupInfo[]> => {
    if (!fs.existsSync(backupsDir())) {
      return []
    }

    const files = fs.readdirSync(backupsDir())
    const backups: BackupInfo[] = []

    for (const file of files) {
      if (file.endsWith(".zip")) {
        const filePath = path.join(backupsDir(), file)
        const stats = fs.statSync(filePath)
        backups.push({
          filename: file,
          size: stats.size,
          sizeFormatted: formatBytes(stats.size),
          createdAt: backupDate(file) ?? stats.mtime,
        })
      }
    }

    // Sort by creation date, newest first
    backups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

    return backups
  })

export const deleteBackup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.string().min(1).max(255)))
  .handler(async ({ data: filename }): Promise<void> => {
    // Security: the file must be a .zip inside the backups directory
    const filePath = resolveInside(backupsDir(), filename)
    if (!filePath || !filename.endsWith(".zip")) {
      throw new AppError("INVALID_INPUT", "Ungültiger Backup-Dateiname")
    }

    if (!fs.existsSync(filePath)) throw notFound("Backup")
    fs.unlinkSync(filePath)
  })

export interface RestoreResult {
  itemsRestored: number
  locationsRestored: number
  categoriesRestored: number
  changelogRestored: number
  /** Days with search counts; null when the backup has none (before v3) */
  searchDaysRestored: number | null
  /** Rows of item views; null when the backup has none (before v3) */
  itemViewsRestored: number | null
  usersAdded: number
  /** Accounts in the backup that an admin has deleted: they stay deleted */
  deletedUsersSkipped: number
  imagesRestored: number
}

// Stays well below Postgres' limit of 65535 bind parameters per statement
const INSERT_CHUNK_SIZE = 500

function chunk<T>(rows: T[]): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
    chunks.push(rows.slice(i, i + INSERT_CHUNK_SIZE))
  }
  return chunks
}

/** Starts restoring a backup; `checkRestore` has the result */
export const startRestore = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.string().min(1).max(255)))
  .handler(async ({ data: filename }) =>
    restoreTasks.start(filename, () =>
      keepDuring(filename, () => restoreBackup(filename)),
    ),
  )

export const checkRestore = createServerFn()
  .middleware([adminGuardMiddleware])
  .validator(input(taskIdSchema))
  .handler(({ data: taskId }) => restoreTasks.check(taskId))

async function restoreBackup(filename: string): Promise<RestoreResult> {
  // Security: the file must be a .zip inside the backups directory
  const filePath = resolveInside(backupsDir(), filename)
  if (!filePath || !filename.endsWith(".zip")) {
    throw new AppError("INVALID_INPUT", "Ungültiger Backup-Dateiname")
  }

  if (!fs.existsSync(filePath)) {
    throw notFound("Backup")
  }

  const databaseJson = await readBackupDatabase(filePath)
  if (databaseJson === null) {
    throw new AppError(
      "INVALID_INPUT",
      "Ungültiges Backup: database.json fehlt",
    )
  }

  // Parse before touching anything, so a broken backup changes nothing
  const backupData = parseBackupData(databaseJson)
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
  } = backupData.tables

  // All-or-nothing: if any insert fails, the current data stays untouched
  const { usersAdded, deletedUsersSkipped } = await db.transaction(
    async (tx) => {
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
    },
  )

  // Images only after the database commit, so a failed restore leaves
  // them as they were
  const imagesRestored = await extractBackupImages(filePath, imageFolders())

  return {
    itemsRestored: items.length,
    locationsRestored: locations.length,
    categoriesRestored: categories.length,
    changelogRestored: changelog.length,
    searchDaysRestored: searchCounts?.length ?? null,
    itemViewsRestored: itemViews?.length ?? null,
    usersAdded,
    deletedUsersSkipped,
    imagesRestored,
  }
}
