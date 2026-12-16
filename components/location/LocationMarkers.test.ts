import type { Item, Location } from "@server/app/types"
import { describe, expect, it } from "vitest"
import { collectMarkers } from "./LocationMarkers"

const at = (x: number, y: number) => ({
  parentLocationMarker: { id: 0, x, y },
})
// Only what collectMarkers reads
const aLocation = (id: number, extra: Partial<Location> = {}) =>
  ({ id, name: `Ort ${id}`, parentLocationMarker: null, ...extra }) as Location
const anItem = (id: number, extra: Partial<Item> = {}) =>
  ({ id, name: `Item ${id}`, parentLocationMarker: null, ...extra }) as Item

describe("collectMarkers", () => {
  it("numbers the marked sublocations in list order, skipping unmarked ones", () => {
    const markers = collectMarkers(
      [aLocation(1, at(10, 10)), aLocation(2), aLocation(3, at(50, 50))],
      [],
    )
    expect(markers.map(({ id, number }) => [id, number])).toEqual([
      [1, 1],
      [3, 2],
    ])
  })

  it("leaves items without a number, after the sublocations", () => {
    const markers = collectMarkers(
      [aLocation(1, at(10, 10))],
      [anItem(9, at(20, 30)), anItem(8)],
    )
    expect(markers).toEqual([
      expect.objectContaining({ kind: "location", id: 1, number: 1 }),
      { key: "i9", kind: "item", id: 9, label: "Item 9", x: 20, y: 30 },
    ])
  })
})
