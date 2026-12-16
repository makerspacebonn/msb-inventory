import { describe, expect, it } from "vitest"
import { putAwayUndone } from "./putAway"

const ME = "user-1"
const HERE = 7
const aPutAway = (overrides = {}) => ({
  userId: ME,
  beforeValues: {
    locationId: 3,
    parentLocationMarker: { id: 3, x: 10, y: 20 },
  },
  afterValues: { locationId: HERE, parentLocationMarker: null },
  ...overrides,
})

describe("putAwayUndone", () => {
  it("restores the place and marker it had", () => {
    expect(putAwayUndone(aPutAway(), ME, HERE)).toEqual({
      locationId: 3,
      parentLocationMarker: { id: 3, x: 10, y: 20 },
    })
  })

  it("brings a missing report back that putting away cleared", () => {
    const last = aPutAway({
      beforeValues: { locationId: null, missingSince: "2026-12-01T10:00:00Z" },
      afterValues: { locationId: HERE, missingSince: null },
    })
    expect(putAwayUndone(last, ME, HERE)).toEqual({
      locationId: null,
      missingSince: new Date("2026-12-01T10:00:00Z"),
    })
  })

  it.each([
    ["no change at all", undefined],
    ["someone else's change", aPutAway({ userId: "user-2" })],
    [
      "a later change elsewhere",
      aPutAway({ afterValues: { locationId: 9, parentLocationMarker: null } }),
    ],
    [
      "values that aren't a place",
      aPutAway({ beforeValues: { locationId: "Regal" } }),
    ],
  ])("refuses %s", (_, last) => {
    expect(putAwayUndone(last, ME, HERE)).toBeNull()
  })
})
