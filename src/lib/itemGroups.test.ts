import { describe, expect, it } from "vitest"
import { setPlacement } from "./itemGroups"

const at = (id: number, locationId: number | null) => ({ id, locationId })

describe("setPlacement", () => {
  it("finds nothing wrong when all members are in one place", () => {
    expect(setPlacement([at(1, 5), at(2, 5), at(3, 5)])).toEqual({
      usualLocationId: 5,
      strayIds: new Set(),
      scattered: false,
    })
  })

  it("names the members that are somewhere else than most", () => {
    expect(setPlacement([at(1, 5), at(2, 5), at(3, 7), at(4, null)])).toEqual({
      usualLocationId: 5,
      strayIds: new Set([3, 4]),
      scattered: false,
    })
  })

  it.each([
    ["two members in two places", [at(1, 5), at(2, 7)]],
    [
      "no place with more members than another",
      [at(1, 5), at(2, 5), at(3, 7), at(4, 7)],
    ],
    ["most members without a location", [at(1, null), at(2, null), at(3, 5)]],
  ])("names no one for %s, but says the set is spread", (_, members) => {
    expect(setPlacement(members)).toEqual({
      usualLocationId: null,
      strayIds: new Set(),
      scattered: true,
    })
  })

  it("isn't spread with a single member or none", () => {
    expect(setPlacement([at(1, 5)]).scattered).toBe(false)
    expect(setPlacement([]).scattered).toBe(false)
    expect(setPlacement([at(1, null)]).scattered).toBe(false)
  })
})
