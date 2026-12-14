import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import type { BackupTables } from "./backupFormat"
import { restorableLendings } from "./backupLendings"

type Lending = BackupTables["lendings"][number]

const aLending = (overrides: Partial<Lending> = {}): Lending => ({
  id: 1,
  itemId: 7,
  userId: "anna",
  recordedBy: null,
  dueAt: new Date("2026-12-20T12:00:00Z"),
  ...overrides,
})

const users = new Set(["anna", "admin"])

describe("restorableLendings", () => {
  it.each([
    ["a member's that still exists", { userId: "anna" }, true],
    ["one of a deleted account", { userId: "gone" }, false],
    ["an external one", { userId: null, externalName: "Gast" }, true],
  ] as const)("brings back %s: %s", (_, overrides, kept) => {
    const restored = restorableLendings([aLending(overrides)], users)
    expect(restored.length === 1).toBe(kept)
  })

  it("keeps who recorded it while that account exists", () => {
    const [kept] = restorableLendings(
      [aLending({ recordedBy: "admin" })],
      users,
    )
    expect(defined(kept, "kept lending").recordedBy).toBe("admin")
  })

  it("forgets who recorded it when that account is gone", () => {
    const [kept] = restorableLendings(
      [aLending({ userId: null, recordedBy: "gone" })],
      users,
    )
    expect(kept).toEqual(aLending({ userId: null, recordedBy: null }))
  })
})
