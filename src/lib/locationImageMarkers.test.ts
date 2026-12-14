import { describe, expect, it } from "vitest"
import { markersOnImage, planImageMarkers } from "./locationImageMarkers"

const shelf = { id: 1, parentLocationMarker: { id: 1, x: 10, y: 20 } }
const unplaced = { id: 2, parentLocationMarker: null }
const withoutField = { id: 3 }
const drill = { id: 1, parentLocationMarker: { id: 1, x: 30, y: 40 } }

describe("markersOnImage", () => {
  it("lists sublocations, then items, each with its kind", () => {
    expect(markersOnImage([shelf], [drill])).toEqual([
      { kind: "location", id: 1, marker: shelf.parentLocationMarker },
      { kind: "item", id: 1, marker: drill.parentLocationMarker },
    ])
  })

  it("leaves out entries without a marker", () => {
    expect(markersOnImage([unplaced, withoutField], [withoutField])).toEqual([])
  })
})

describe("planImageMarkers", () => {
  it("returns the markers that move", () => {
    const moved = { kind: "item" as const, id: 1, marker: { x: 35, y: 45 } }
    expect(
      planImageMarkers(
        [shelf],
        [drill],
        [{ kind: "location", id: 1, marker: { x: 10, y: 20 } }, moved],
      ),
    ).toEqual({ ok: true, changes: [moved] })
  })

  it("treats a removed marker as a change", () => {
    const removed = { kind: "location" as const, id: 1, marker: null }
    expect(planImageMarkers([shelf], [], [removed])).toEqual({
      ok: true,
      changes: [removed],
    })
  })

  it("rejects updates that miss a marker placed since", () => {
    expect(planImageMarkers([shelf], [drill], [])).toEqual({
      ok: false,
      problem: "outdated",
    })
  })

  it("keeps item and location with the same id apart", () => {
    expect(
      planImageMarkers(
        [shelf],
        [],
        [{ kind: "item", id: 1, marker: { x: 10, y: 20 } }],
      ),
    ).toEqual({ ok: false, problem: "outdated" })
  })
})
