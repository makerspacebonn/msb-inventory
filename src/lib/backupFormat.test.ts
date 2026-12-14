import { getTableName, is } from "drizzle-orm"
import { PgTable } from "drizzle-orm/pg-core"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import * as schema from "../drizzle/schema"
import {
  BACKED_UP_TABLES,
  BACKUP_FORMAT_VERSION,
  EXCLUDED_TABLES,
  parseBackupData,
} from "./backupFormat"

describe("backup table coverage", () => {
  it("covers every schema table, either backed up or deliberately excluded", () => {
    const schemaTables = Object.values(schema)
      .filter((value) => is(value, PgTable))
      .map((table) => getTableName(table as PgTable))
      .sort()

    const handled = [...BACKED_UP_TABLES, ...Object.keys(EXCLUDED_TABLES)]

    expect(handled.sort()).toEqual(schemaTables)
  })
})

describe("parseBackupData", () => {
  it("reads a current backup and turns timestamps back into dates", () => {
    const data = parseBackupData(
      JSON.stringify({
        formatVersion: BACKUP_FORMAT_VERSION,
        exportedAt: "2026-11-01T10:00:00.000Z",
        tables: {
          users: [
            { id: "u1", name: "Anna", createdAt: "2026-01-01T00:00:00.000Z" },
          ],
          categories: [{ id: 3, name: "Werkzeug" }],
          locations: [{ id: 1, name: "Regal" }],
          items: [
            { id: 7, name: "Hammer", createdAt: "2026-02-01T00:00:00.000Z" },
          ],
          changelog: [
            {
              id: 1,
              entityType: "item",
              entityId: 7,
              changeType: "create",
              changedAt: "2026-02-01T00:00:00.000Z",
            },
          ],
          searchCounts: [{ day: "2026-02-01", count: 12 }],
          itemViews: [{ itemId: 7, day: "2026-02-01", count: 3 }],
          deletedUsers: [
            { userId: "u2", deletedAt: "2026-02-01T00:00:00.000Z" },
          ],
        },
      }),
    )

    expect(data.formatVersion).toBe(BACKUP_FORMAT_VERSION)
    // Days stay strings: they are calendar days, not moments
    expect(data.tables.searchCounts).toEqual([{ day: "2026-02-01", count: 12 }])
    expect(data.tables.itemViews).toEqual([
      { itemId: 7, day: "2026-02-01", count: 3 },
    ])
    const [user] = data.tables.users
    const [item] = data.tables.items
    const [change] = data.tables.changelog
    expect(defined(user, "user").createdAt).toEqual(
      new Date("2026-01-01T00:00:00.000Z"),
    )
    expect(defined(item, "item").createdAt).toBeInstanceOf(Date)
    expect(defined(change, "change").changedAt).toBeInstanceOf(Date)
    expect(data.tables.categories).toEqual([{ id: 3, name: "Werkzeug" }])
    expect(data.tables.deletedUsers).toEqual([
      { userId: "u2", deletedAt: new Date("2026-02-01T00:00:00.000Z") },
    ])
  })

  it("reads item groups with their dates", () => {
    const data = parseBackupData(
      JSON.stringify({
        formatVersion: BACKUP_FORMAT_VERSION,
        exportedAt: "2026-12-12T10:00:00.000Z",
        tables: {
          itemGroups: [
            {
              id: 2,
              name: "Lötstation",
              kind: "set",
              createdAt: "2026-12-12T09:00:00.000Z",
              updatedAt: null,
            },
          ],
          itemGroupMembers: [
            { groupId: 2, itemId: 7, addedAt: "2026-12-12T09:00:00.000Z" },
          ],
        },
      }),
    )
    expect(data.tables.itemGroups[0]?.createdAt).toEqual(
      new Date("2026-12-12T09:00:00.000Z"),
    )
    expect(data.tables.itemGroupMembers).toEqual([
      { groupId: 2, itemId: 7, addedAt: new Date("2026-12-12T09:00:00.000Z") },
    ])
  })

  it("restores old backups that only contain items and locations", () => {
    const data = parseBackupData(
      JSON.stringify({
        exportedAt: "2025-06-01T10:00:00.000Z",
        tables: {
          locations: [{ id: 1, name: "Regal" }],
          items: [
            { id: 1, name: "Hammer", category: "Werkzeug" },
            { id: 2, name: "Zange", category: " Werkzeug " },
            { id: 3, name: "Kabel", category: "Elektronik" },
            { id: 4, name: "Ohne", category: null },
          ],
        },
      }),
    )

    expect(data.formatVersion).toBe(1)
    expect(data.tables.users).toEqual([])
    expect(data.tables.changelog).toEqual([])
    expect(data.tables.deletedUsers).toEqual([])
    expect(data.tables.itemGroups).toEqual([])
    expect(data.tables.itemGroupMembers).toEqual([])
    // Restoring it leaves the current search counts alone
    expect(data.tables.searchCounts).toBeUndefined()
    expect(data.tables.locations).toHaveLength(1)
    expect(data.tables.categories).toEqual([
      { name: "Elektronik" },
      { name: "Werkzeug" },
    ])
  })

  it("rejects backups from a newer format", () => {
    expect(() =>
      parseBackupData(
        JSON.stringify({
          formatVersion: BACKUP_FORMAT_VERSION + 1,
          exportedAt: "2027-01-01T00:00:00.000Z",
          tables: {},
        }),
      ),
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_INPUT",
        message: expect.stringContaining("Bitte die App aktualisieren"),
      }),
    )
  })
})
