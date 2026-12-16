import { describe, expect, it } from "vitest"
import { withSaveRules } from "./itemSaveRules"

const since = new Date("2026-12-01T10:00:00Z")
const saved = (fields: Partial<Parameters<typeof withSaveRules>[1]> = {}) => ({
  locationId: 10,
  missingSince: null,
  usedUpSince: null,
  ...fields,
})

describe("withSaveRules", () => {
  it.each([
    ["moved elsewhere", { locationId: 11 }, { missingSince: null }],
    ["kept where it was", { locationId: 10 }, {}],
    ["saved without a location", {}, {}],
  ])("a missing item %s", (_, item, expected) => {
    const ruled = withSaveRules(item, saved({ missingSince: since }))
    expect(ruled).toEqual({ ...item, ...expected })
  })

  it.each([
    [
      "no longer a consumable",
      { consumable: false },
      {
        usedUpSince: null,
        orderedSince: null,
        orderedBy: null,
        reorderNote: null,
      },
    ],
    ["still a consumable", { consumable: true }, {}],
    ["saved without saying", {}, {}],
  ])("a used-up item %s", (_, item, expected) => {
    const ruled = withSaveRules(item, saved({ usedUpSince: since }))
    expect(ruled).toEqual({ ...item, ...expected })
  })

  it("leaves a new item as it was entered", () => {
    const item = { name: "Säge", locationId: 11, consumable: false }
    expect(withSaveRules(item, undefined)).toEqual(item)
  })
})
