import { describe, expect, it } from "vitest"
import { barButtons } from "./itemBarActions"

const anItem = (overrides: Partial<Parameters<typeof barButtons>[0]> = {}) => ({
  missing: false,
  usedUp: false,
  consumable: false,
  hasLocation: true,
  ...overrides,
})

describe("barButtons", () => {
  it.each([
    ["a tool", anItem(), "notHere:outline edit:primary"],
    ["a tool without location", anItem({ hasLocation: false }), "edit:primary"],
    [
      "a consumable",
      anItem({ consumable: true }),
      "reorder:primary notHere:outline edit:icon",
    ],
    [
      "a consumable without location",
      anItem({ consumable: true, hasLocation: false }),
      "reorder:primary edit:icon",
    ],
    [
      "a used-up consumable",
      anItem({ consumable: true, usedUp: true }),
      "refilled:primary edit:icon",
    ],
    [
      "a missing item",
      anItem({ missing: true }),
      "found:primary elsewhere:outline",
    ],
    [
      "a missing, used-up consumable",
      anItem({ missing: true, usedUp: true, consumable: true }),
      "found:primary elsewhere:outline",
    ],
  ])("%s", (_, item, expected) => {
    expect(
      barButtons(item)
        .map(({ action, look }) => `${action}:${look}`)
        .join(" "),
    ).toBe(expected)
  })

  it("always has exactly one main action", () => {
    for (const missing of [true, false])
      for (const usedUp of [true, false])
        for (const consumable of [true, false])
          for (const hasLocation of [true, false]) {
            const looks = barButtons({
              missing,
              usedUp,
              consumable,
              hasLocation,
            }).map(({ look }) => look)
            expect(looks.filter((look) => look === "primary")).toHaveLength(1)
          }
  })
})
