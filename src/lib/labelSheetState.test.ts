import { describe, expect, it } from "vitest"
import {
  applyLabelSheetChange,
  EMPTY_LABEL_SHEET,
  type LabelSheetChange,
  type LabelSheetState,
  labelSheetChangeSchema,
  MAX_ENTRIES,
} from "./labelSheetState"

const drill = { kind: "item" as const, id: 1, name: "Bohrmaschine" }
const shelf = { kind: "location" as const, id: 1, name: "Regal A" }

function aSheet(overrides: Partial<LabelSheetState> = {}): LabelSheetState {
  return { ...EMPTY_LABEL_SHEET, ...overrides }
}

const apply = (state: LabelSheetState, ...changes: LabelSheetChange[]) =>
  changes.reduce(applyLabelSheetChange, state)

describe("applyLabelSheetChange", () => {
  it("adds entries once, with one copy, keeping item and location apart", () => {
    const sheet = apply(
      aSheet(),
      { type: "add", entries: [drill, shelf, drill] },
      { type: "add", entries: [drill] },
    )
    expect(sheet.entries).toEqual([
      { ...drill, copies: 1 },
      { ...shelf, copies: 1 },
    ])
  })

  it("adding the same entries twice changes nothing the second time", () => {
    const once = apply(aSheet(), { type: "add", entries: [drill, shelf] })
    expect(apply(once, { type: "add", entries: [drill, shelf] })).toEqual(once)
  })

  it("stops adding at the maximum number of entries", () => {
    const many = Array.from({ length: MAX_ENTRIES + 5 }, (_, i) => ({
      kind: "item" as const,
      id: i + 1,
      name: `Item ${i + 1}`,
    }))
    const sheet = apply(aSheet(), { type: "add", entries: many })
    expect(sheet.entries).toHaveLength(MAX_ENTRIES)
  })

  it("removes only the given entry", () => {
    const sheet = apply(
      aSheet(),
      { type: "add", entries: [drill, shelf] },
      { type: "remove", kind: "item", id: 1 },
    )
    expect(sheet.entries).toEqual([{ ...shelf, copies: 1 }])
  })

  it.each([
    [3, 3],
    [2.6, 3],
    [0, 1],
    [-4, 1],
    [500, 99],
    [Number.NaN, 1],
  ])("sets %s copies as %s", (asked, stored) => {
    const sheet = apply(
      aSheet(),
      { type: "add", entries: [drill] },
      { type: "setCopies", kind: "item", id: 1, copies: asked },
    )
    expect(sheet.entries[0]?.copies).toBe(stored)
  })

  it("clearing empties the list and ends collecting, but keeps the next free labels", () => {
    const sheet = apply(
      aSheet(),
      { type: "setCollecting", collecting: true },
      { type: "add", entries: [drill] },
      { type: "setStart", templateId: "avery-l7163", start: 4 },
      { type: "clear" },
    )
    expect(sheet).toEqual(aSheet({ startByTemplate: { "avery-l7163": 4 } }))
  })

  it("keeps the next free label per sheet type", () => {
    const sheet = apply(
      aSheet(),
      { type: "setStart", templateId: "a", start: 4 },
      { type: "setStart", templateId: "b", start: 7 },
      { type: "setStart", templateId: "a", start: 9 },
    )
    expect(sheet.startByTemplate).toEqual({ a: 9, b: 7 })
  })

  it("leaves the old state as it is", () => {
    const before = aSheet({ entries: [{ ...drill, copies: 1 }] })
    const copy = structuredClone(before)
    apply(before, { type: "remove", kind: "item", id: 1 }, { type: "clear" })
    expect(before).toEqual(copy)
  })
})

describe("labelSheetChangeSchema", () => {
  it.each([
    { type: "drop" },
    { type: "add", entries: [{ kind: "user", id: 1, name: "x" }] },
    { type: "remove", kind: "item", id: -1 },
    { type: "setStart", templateId: "", start: 1 },
    { type: "setStart", templateId: "a", start: 1.5 },
  ])("rejects %o", (change) => {
    expect(labelSheetChangeSchema.safeParse(change).success).toBe(false)
  })
})
