import { describe, expect, it } from "vitest"
import { groupSummary, setPlacement, whereSetIs } from "./itemGroups"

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

describe("groupSummary", () => {
  const member = (
    id: number,
    locationId: number | null,
    name = `Teil ${id}`,
  ) => ({
    id,
    locationId,
    name,
    locationName: locationId === null ? null : `Ort ${locationId}`,
  })
  const self = member(1, 5)

  it.each([
    ["alone", "set", [self], "Noch keine anderen Items."],
    [
      "one other, same place",
      "set",
      [self, member(2, 5, "Netzteil")],
      "Netzteil liegt am selben Ort.",
    ],
    [
      "one other, elsewhere",
      "set",
      [self, member(2, 7, "Netzteil")],
      "Netzteil liegt in Ort 7.",
    ],
    [
      "one other, no place",
      "system",
      [self, member(2, null, "Akku")],
      "Akku hat keinen Ort.",
    ],
    [
      "a system",
      "system",
      [self, member(2, 7), member(3, 8)],
      "2 weitere Items.",
    ],
    [
      "a set together",
      "set",
      [self, member(2, 5), member(3, 5)],
      "2 weitere Items, alle am selben Ort.",
    ],
    [
      "a set, one part elsewhere",
      "set",
      [self, member(2, 5), member(3, 9)],
      "2 weitere Items, 1 davon woanders.",
    ],
    [
      "a set, this one elsewhere",
      "set",
      [member(1, 9), member(2, 5), member(3, 5)],
      "2 weitere Items; dieses liegt woanders als der Rest.",
    ],
    [
      "a scattered set",
      "set",
      [self, member(2, 6), member(3, 7)],
      "2 weitere Items, an verschiedenen Orten.",
    ],
  ] as const)("%s", (_, kind, members, expected) => {
    expect(groupSummary({ kind, members: [...members] }, members[0])).toBe(
      expected,
    )
  })
})

describe("whereSetIs", () => {
  it.each([
    [[], false, "alle am selben Ort"],
    [[3], false, "1 davon woanders"],
    [[], true, "an verschiedenen Orten"],
  ])("strays %j, scattered %s", (stray, scattered, expected) => {
    expect(whereSetIs({ strayIds: new Set(stray), scattered })).toBe(expected)
  })
})
