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

async function createBackup(): Promise<BackupInfo> {
  // Ensure backups directory exists
  if (!fs.existsSync(backupsDir())) {
    fs.mkdirSync(backupsDir(), { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const backupName = `backup-${timestamp}`
  const zipPath = path.join(backupsDir(), `${backupName}.zip`)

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
