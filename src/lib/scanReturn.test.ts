import { describe, expect, it } from "vitest"
import { itemIdOf, scanOutcome } from "./scanReturn"

const now = new Date("2026-12-13T12:00:00Z")
const yesterday = new Date("2026-12-12T12:00:00Z")
const tomorrow = new Date("2026-12-14T12:00:00Z")

const aLending = (id: number, startedAt = yesterday) => ({
  item: { id, name: `Item ${id}` },
  startedAt,
})

describe("itemIdOf", () => {
  it.each([
    ["https://inventar.makerspace-bonn.de/i/42", 42],
    ["https://inventar.makerspace-bonn.de/i/42/", 42],
    ["http://localhost:3000/i/7", 7],
    [" https://old.example/i/3 ", 3],
  ])("reads the item from %s", (text, id) => {
    expect(itemIdOf(text)).toBe(id)
  })

  it.each([
    "https://inventar.makerspace-bonn.de/l/42", // a location's label
    "https://example.com/i/abc",
    "https://example.com/i/42/edit",
    "https://example.com/i/1234567890", // more than an id holds
    "42",
    "Hallo",
    "",
  ])("finds no item in %s", (text) => {
    expect(itemIdOf(text)).toBeNull()
  })
})

describe("scanOutcome", () => {
  const mine = [aLending(1), aLending(2, tomorrow)]
  const scan = (id: number, collected: number[] = []) =>
    scanOutcome(`https://x.example/i/${id}`, mine, collected, now)

  it("collects the member's item under way", () => {
    expect(scan(1)).toEqual({ kind: "collected", lending: mine[0] })
  })

  it("ignores a label scanned before", () => {
    expect(scan(1, [1])).toEqual({ kind: "again" })
  })

  it("can't give back what hasn't been picked up yet", () => {
    expect(scan(2)).toEqual({ kind: "announced", name: "Item 2" })
  })

  it("leaves items the member hasn't borrowed", () => {
    expect(scan(3)).toEqual({ kind: "notMine", itemId: 3 })
  })

  it("tells other QR codes apart", () => {
    expect(scanOutcome("WIFI:S:Space;;", mine, [], now)).toEqual({
      kind: "noLabel",
    })
  })
})
