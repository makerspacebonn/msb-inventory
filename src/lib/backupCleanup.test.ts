import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { keepDuring, removeExpiredBackups } from "./backupCleanup"

const NOW = new Date("2026-12-09T12:00:00.000Z")
const OLD = [
  "backup-2026-01-01T00-00-00-000Z.zip",
  "backup-2026-01-02T00-00-00-000Z.zip",
] as const
const KEPT = [
  "backup-2026-12-01T00-00-00-000Z.zip",
  "backup-2026-12-02T00-00-00-000Z.zip",
  "backup-2026-12-03T00-00-00-000Z.zip",
  "vor-dem-umzug.zip",
]

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "backups-"))
  for (const name of [...OLD, ...KEPT]) {
    fs.writeFileSync(path.join(dir, name), "x")
  }
})
afterEach(() => fs.rmSync(dir, { recursive: true }))

describe("removeExpiredBackups", () => {
  it("removes expired backups, and nothing when run again", async () => {
    expect(await removeExpiredBackups(dir, NOW)).toBe(2)
    expect(fs.readdirSync(dir).sort()).toEqual(KEPT)
    expect(await removeExpiredBackups(dir, NOW)).toBe(0)
  })

  it("removes what an interrupted backup left, but not a running one", async () => {
    const left = "backup-2026-12-07T00-00-00-000Z.zip.partial"
    const running = "backup-2026-12-09T11-59-00-000Z.zip.partial"
    for (const name of [left, running]) {
      fs.writeFileSync(path.join(dir, name), "x")
    }
    expect(await removeExpiredBackups(dir, NOW)).toBe(3)
    expect(fs.readdirSync(dir)).toContain(running)
    expect(fs.readdirSync(dir)).not.toContain(left)
  })

  it("leaves a backup alone while it is being restored", async () => {
    await keepDuring(OLD[0], async () => {
      expect(await removeExpiredBackups(dir, NOW)).toBe(1)
      expect(fs.readdirSync(dir)).toContain(OLD[0])
    })
    await keepDuring(OLD[0], () => Promise.reject(new Error("broken"))).catch(
      () => {},
    )
    expect(await removeExpiredBackups(dir, NOW)).toBe(1)
  })

  it("has nothing to do before the first backup", async () => {
    expect(await removeExpiredBackups(path.join(dir, "none"), NOW)).toBe(0)
  })
})
