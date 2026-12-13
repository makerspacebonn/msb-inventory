import { describe, expect, it } from "vitest"
import { AppError } from "./errors"
import {
  createTracked,
  deleteTracked,
  type TrackedStore,
  updateTracked,
} from "./trackedChanges"
import type { RecordedChange } from "./undoEntityChange"

type Thing = { id: number; name: string; note: string | null; tags: string[] }

/** A store in memory, so recording can be checked without a database */
function fakeStore(things: Thing[]) {
  const rows = new Map(things.map((t) => [t.id, { ...t }]))
  let nextId = 100
  const store: TrackedStore<Thing> = {
    entityType: "item",
    label: "Item",
    findById: async (id) => {
      const row = rows.get(id)
      return row && { ...row }
    },
    create: async (values) => {
      const row = { name: "", note: null, tags: [], ...values, id: nextId++ }
      rows.set(row.id, row)
      return { ...row }
    },
    update: async (id, fields) => {
      const row = rows.get(id)
      if (!row) return undefined
      Object.assign(row, fields)
      return { ...row }
    },
    delete: async (id) => rows.delete(id),
  }
  const recorded: RecordedChange[] = []
  const context = {
    userId: "someone",
    record: async (change: RecordedChange) => {
      recorded.push(change)
    },
  }
  return { store, rows, recorded, context }
}

const drill: Thing = { id: 7, name: "Bohrer", note: null, tags: ["Holz"] }

describe("createTracked", () => {
  it("creates and records the values it was given", async () => {
    const { store, recorded, context } = fakeStore([])

    const created = await createTracked(
      store,
      { name: "Säge", note: undefined },
      context,
    )

    expect(created).toMatchObject({ id: 100, name: "Säge" })
    expect(recorded).toEqual([
      {
        entityType: "item",
        entityId: 100,
        changeType: "create",
        userId: "someone",
        before: null,
        after: created,
        changedFields: ["name"],
      },
    ])
  })
})

describe("updateTracked", () => {
  it("records only the fields whose values changed", async () => {
    const { store, recorded, context } = fakeStore([drill])

    const after = await updateTracked(
      store,
      7,
      () => ({ name: "Akkubohrer", tags: ["Holz"] }),
      context,
    )

    expect(after.name).toBe("Akkubohrer")
    expect(recorded).toEqual([
      {
        entityType: "item",
        entityId: 7,
        changeType: "update",
        userId: "someone",
        before: drill,
        after,
        changedFields: ["name"],
      },
    ])
  })

  it("records nothing when no value changes", async () => {
    const { store, recorded, context } = fakeStore([drill])

    await updateTracked(store, 7, () => ({ name: "Bohrer" }), context)

    expect(recorded).toEqual([])
  })

  it("changes and records nothing when the change says so", async () => {
    const { store, rows, recorded, context } = fakeStore([drill])

    const result = await updateTracked(store, 7, () => null, context)

    expect(result).toEqual(drill)
    expect(rows.get(7)).toEqual(drill)
    expect(recorded).toEqual([])
  })

  it("decides the change from the current values", async () => {
    const { store, context } = fakeStore([drill])

    const after = await updateTracked(
      store,
      7,
      (before) => ({ tags: [...before.tags, "Metall"] }),
      context,
    )

    expect(after.tags).toEqual(["Holz", "Metall"])
  })

  it("names what doesn't exist", async () => {
    const { store, recorded, context } = fakeStore([])

    await expect(
      updateTracked(store, 7, () => ({ name: "x" }), context),
    ).rejects.toEqual(new AppError("NOT_FOUND", "Item nicht gefunden"))
    expect(recorded).toEqual([])
  })
})

describe("deleteTracked", () => {
  it("deletes and records everything that was there", async () => {
    const { store, rows, recorded, context } = fakeStore([drill])

    await deleteTracked(store, 7, context)

    expect(rows.has(7)).toBe(false)
    expect(recorded).toEqual([
      {
        entityType: "item",
        entityId: 7,
        changeType: "delete",
        userId: "someone",
        before: drill,
        after: null,
        changedFields: ["id", "name", "note", "tags"],
      },
    ])
  })

  it("names what doesn't exist", async () => {
    const { store, recorded, context } = fakeStore([])

    await expect(deleteTracked(store, 7, context)).rejects.toEqual(
      new AppError("NOT_FOUND", "Item nicht gefunden"),
    )
    expect(recorded).toEqual([])
  })
})
