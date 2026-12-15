import { describe, expect, it } from "vitest"
import { itemStatuses } from "./itemStatus"

const item = { missingSince: null, usedUpSince: null, locationId: 3 }

describe("itemStatuses", () => {
  it("is empty for an item in its place", () => {
    expect(itemStatuses(item, true)).toEqual([])
  })

  it("lists missing and used up, in that order", () => {
    const now = new Date()
    expect(
      itemStatuses({ ...item, missingSince: now, usedUpSince: now }, true),
    ).toEqual(["missing", "usedUp"])
  })

  it("says there's no place only to viewers who see places", () => {
    expect(itemStatuses({ ...item, locationId: null }, true)).toEqual([
      "noPlace",
    ])
    expect(itemStatuses({ ...item, locationId: null }, false)).toEqual([])
  })
})
