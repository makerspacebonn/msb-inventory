import fs from "node:fs"
import path from "node:path"
import { backupDate, expiredBackups } from "./backupRetention"
import { savedFolder } from "./serverConfig"

/** Where backups are kept, under the save path */
export const backupsDir = () => savedFolder("backups")

const DAY = 24 * 60 * 60 * 1000
const PARTIAL = ".partial"

const inUse = new Set<string>()

/** Keeps a backup from being removed while it is being restored */
export async function keepDuring<T>(
  filename: string,
  run: () => Promise<T>,
): Promise<T> {
  inUse.add(filename)
  try {
    return await run()
  } finally {
    inUse.delete(filename)
  }
}

/**
 * Removes backups that are too old (see backupRetention.ts), and what a
 * backup left that was interrupted by a restart; returns how many files
 */
export async function removeExpiredBackups(
  dir: string,
  now: Date,
): Promise<number> {
  if (!fs.existsSync(dir)) return 0
  const filenames = await fs.promises.readdir(dir)
  const interrupted = filenames.filter((filename) => {
    if (!filename.endsWith(PARTIAL)) return false
    const started = backupDate(filename.slice(0, -PARTIAL.length))
    return started !== null && now.getTime() - started.getTime() > DAY
  })
  const remove = [...expiredBackups(filenames, now), ...interrupted].filter(
    (filename) => !inUse.has(filename),
  )
  for (const filename of remove) {
    await fs.promises.rm(path.join(dir, filename), { force: true })
  }
  return remove.length
}
