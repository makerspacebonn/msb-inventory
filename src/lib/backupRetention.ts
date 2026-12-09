/**
 * How long backups are kept: they contain accounts and the changelog. Also
 * stated in docs/Datenschutz.md. Free of server code, so pages can name it
 */
export const KEEP_BACKUPS_DAYS = 90
/** These stay however old they are, so there is always something to restore */
export const KEEP_NEWEST_BACKUPS = 3

const DAY = 24 * 60 * 60 * 1000

/**
 * When the app made a backup, from its name: the file's own date changes
 * when it is copied, e.g. to another server. Null for other files
 */
export function backupDate(filename: string): Date | null {
  const parts = filename.match(
    /^backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.zip$/,
  )
  if (!parts) return null
  const [, day, hours, minutes, seconds, ms] = parts
  const date = new Date(`${day}T${hours}:${minutes}:${seconds}.${ms}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** The backups to remove; only ones the app made itself */
export function expiredBackups(filenames: string[], now: Date): string[] {
  const before = now.getTime() - KEEP_BACKUPS_DAYS * DAY
  return filenames
    .flatMap((filename) => {
      const date = backupDate(filename)
      return date ? [{ filename, time: date.getTime() }] : []
    })
    .sort((a, b) => b.time - a.time)
    .slice(KEEP_NEWEST_BACKUPS)
    .filter(({ time }) => time < before)
    .map(({ filename }) => filename)
}
