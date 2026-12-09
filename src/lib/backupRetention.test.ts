import { describe, expect, it } from "vitest"
import { backupDate, expiredBackups } from "./backupRetention"

const NOW = new Date("2026-12-09T12:00:00.000Z")
const DAY = 24 * 60 * 60 * 1000

const aBackup = (daysOld: number) =>
  `backup-${new Date(NOW.getTime() - daysOld * DAY).toISOString().replace(/[:.]/g, "-")}.zip`

describe("backupDate", () => {
  it("reads when the app made a backup from its name", () => {
    expect(backupDate("backup-2026-12-09T00-58-10-827Z.zip")).toEqual(
      new Date("2026-12-09T00:58:10.827Z"),
    )
  })

  it.each([
    "vor-dem-umzug.zip",
    "backup-2026-12-09.zip",
    "backup-2026-13-45T99-58-10-827Z.zip",
    "backup-2026-12-09T00-58-10-827Z.zip.partial",
    "kopie-backup-2026-12-09T00-58-10-827Z.zip",
  ])("doesn't take %s for one of the app's", (name) => {
    expect(backupDate(name)).toBeNull()
  })
})

describe("expiredBackups", () => {
  it("names those older than 90 days, whatever their order", () => {
    const files = [400, 1, 91, 2, 89.9, 3].map(aBackup)
    expect(expiredBackups(files, NOW).sort()).toEqual(
      [aBackup(400), aBackup(91)].sort(),
    )
  })

  it("always keeps the newest three, however old", () => {
    expect(expiredBackups([100, 200, 300].map(aBackup), NOW)).toEqual([])
    expect(expiredBackups([100, 200, 300, 400].map(aBackup), NOW)).toEqual([
      aBackup(400),
    ])
    // Also when the clock is far off
    const wrong = new Date(NOW.getTime() + 9999 * DAY)
    expect(expiredBackups([1, 2, 3, 4].map(aBackup), wrong)).toEqual([
      aBackup(4),
    ])
  })

  it("neither removes nor counts files someone else put there", () => {
    const files = [
      "alt.zip",
      "neu.zip",
      "notiz.txt",
      ...[100, 200, 300].map(aBackup),
    ]
    expect(expiredBackups(files, NOW)).toEqual([])
  })
})
