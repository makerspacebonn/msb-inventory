import fs from "node:fs"
import path from "node:path"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError, notFound } from "@/src/lib/errors"
import { input } from "@/src/lib/input"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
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
import { BackupRepository } from "../repositories/BackupRepository"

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

const isBackupFile = (filename: string) => filename.endsWith(".zip")

/** What the list shows of a backup file in the backups directory */
function backupInfo(filename: string): BackupInfo {
  const stats = fs.statSync(path.join(backupsDir(), filename))
  return {
    filename,
    size: stats.size,
    sizeFormatted: formatBytes(stats.size),
    createdAt: backupDate(filename) ?? stats.mtime,
  }
}

/** Security: the file must be a .zip inside the backups directory */
function backupPath(filename: string): string {
  const filePath = resolveInside(backupsDir(), filename)
  if (!filePath || !isBackupFile(filename)) {
    throw new AppError("INVALID_INPUT", "Ungültiger Backup-Dateiname")
  }
  return filePath
}

async function createBackup(): Promise<BackupInfo> {
  // Ensure backups directory exists
  if (!fs.existsSync(backupsDir())) {
    fs.mkdirSync(backupsDir(), { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const filename = `backup-${timestamp}.zip`
  const zipPath = path.join(backupsDir(), filename)

  const tables = await new BackupRepository().readAll()

  const databaseExport: BackupData = {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  }

  // Streams the images from disk into the zip, so the backup size isn't
  // limited by the server's memory
  await writeBackupArchive(
    zipPath,
    JSON.stringify(databaseExport, null, 2),
    imageFolders(),
  )

  return backupInfo(filename)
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

    const backups = fs
      .readdirSync(backupsDir())
      .filter(isBackupFile)
      .map(backupInfo)

    // Sort by creation date, newest first
    backups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

    return backups
  })

export const deleteBackup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.string().min(1).max(255)))
  .handler(async ({ data: filename }): Promise<void> => {
    const filePath = backupPath(filename)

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
  const filePath = backupPath(filename)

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
  const { categories, locations, items, changelog, searchCounts, itemViews } =
    backupData.tables

  // All-or-nothing: if any insert fails, the current data stays untouched
  const { usersAdded, deletedUsersSkipped } =
    await new BackupRepository().replaceAll(backupData.tables)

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
