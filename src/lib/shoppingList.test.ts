import { describe, expect, it } from "vitest"
import type { ItemLink } from "@/src/app/types"
import { refillUndone, shoppingParts, shopsOf } from "./shoppingList"

const aLink = (overrides: Partial<ItemLink> = {}): ItemLink => ({
  url: "https://www.reichelt.de/kleber-p123.html",
  name: "",
  type: "shop",
  ...overrides,
})

describe("shopsOf", () => {
  it("names a shop by its address", () => {
    expect(shopsOf([aLink()])).toEqual([
      { url: "https://www.reichelt.de/kleber-p123.html", name: "reichelt.de" },
    ])
  })

  it("keeps only links to shops", () => {
    expect(
      shopsOf([aLink({ type: "manual" }), aLink({ type: "video" })]),
    ).toEqual([])
  })

  it("finds older links by their name", () => {
    expect(
      shopsOf([
        aLink({ type: "", name: "Bezugsquelle", url: "https://amazon.de/x" }),
      ]),
    ).toEqual([{ url: "https://amazon.de/x", name: "amazon.de" }])
  })

  it("leaves out what isn't a web address", () => {
    expect(shopsOf([aLink({ url: "Baumarkt um die Ecke" })])).toEqual([])
  })

  it("has none without links", () => {
    expect(shopsOf(null)).toEqual([])
  })
})

describe("shoppingParts", () => {
  it("splits what is still to get from what is ordered, keeping the order", () => {
    const a = { id: 1, orderedSince: null }
    const b = { id: 2, orderedSince: new Date() }
    const c = { id: 3, orderedSince: null }
    expect(shoppingParts([a, b, c])).toEqual({ toGet: [a, c], ordered: [b] })
  })
})

describe("refillUndone", () => {
  const refill = {
    userId: "u1",
    beforeValues: {
      usedUpSince: "2026-12-01T10:00:00.000Z",
      orderedSince: "2026-12-02T10:00:00.000Z",
      orderedBy: "u2",
      reorderNote: "blaues PLA, 2 Rollen",
    },
    afterValues: {
      usedUpSince: null,
      orderedSince: null,
      orderedBy: null,
      reorderNote: null,
    },
  }

  it("restores the state before the refill: dates, who ordered, the note", () => {
    expect(refillUndone(refill, "u1")).toEqual({
      usedUpSince: new Date("2026-12-01T10:00:00.000Z"),
      orderedSince: new Date("2026-12-02T10:00:00.000Z"),
      orderedBy: "u2",
      reorderNote: "blaues PLA, 2 Rollen",
    })
  })

  it("restores an item nobody had ordered", () => {
    const notOrdered = {
      ...refill,
      beforeValues: {
        ...refill.beforeValues,
        orderedSince: null,
        orderedBy: null,
      },
    }
    expect(refillUndone(notOrdered, "u1")).toMatchObject({
      orderedSince: null,
      orderedBy: null,
    })
  })

  it.each([
    ["nobody changed it", undefined, "u1"],
    ["someone else refilled it", refill, "u3"],
    [
      "the last change wasn't a refill",
      { ...refill, afterValues: { usedUpSince: "2026-12-03T10:00:00.000Z" } },
      "u1",
    ],
    [
      "it wasn't used up before",
      { ...refill, beforeValues: { usedUpSince: null } },
      "u1",
    ],
  ])("is not possible when %s", (_, last, userId) => {
    expect(refillUndone(last, userId)).toBeNull()
  })
})
