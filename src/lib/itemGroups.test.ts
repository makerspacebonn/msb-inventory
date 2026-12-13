import { describe, expect, it } from "vitest"
import { groupSummary } from "./itemGroups"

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
    ["alone", [self], "Noch keine anderen Items."],
    [
      "one other, same place",
      [self, member(2, 5, "Netzteil")],
      "Netzteil liegt am selben Ort.",
    ],
    [
      "one other, elsewhere",
      [self, member(2, 7, "Netzteil")],
      "Netzteil liegt in Ort 7.",
    ],
    [
      "one other, no place",
      [self, member(2, null, "Akku")],
      "Akku hat keinen Ort.",
    ],
    [
      "several, all here",
      [self, member(2, 5), member(3, 5)],
      "2 weitere Items, alle am selben Ort.",
    ],
    [
      "several, some elsewhere",
      [self, member(2, 5), member(3, 9)],
      "2 weitere Items.",
    ],
    [
      "several, this one has no place",
      [member(1, null), member(2, null), member(3, null)],
      "2 weitere Items.",
    ],
  ] as const)("%s", (_, members, expected) => {
    expect(groupSummary({ members: [...members] }, members[0])).toBe(expected)
  })
})
