import { describe, expect, it } from "vitest"
import { z } from "zod"
import { idSchema, input, markerSchema } from "./input"

// SEC-006

describe("input", () => {
  const check = input(z.object({ itemId: idSchema, marker: markerSchema }))
  const valid = { itemId: 7, marker: { id: 3, x: 0, y: 100 } }

  it("passes valid input on, parsed", () => {
    expect(check(valid)).toEqual(valid)
  })

  it.each([
    ["a missing field", { marker: valid.marker }, "itemId"],
    ["a text for a number", { ...valid, itemId: "7" }, "itemId"],
    ["a negative id", { ...valid, itemId: -1 }, "itemId"],
    ["a fraction as id", { ...valid, itemId: 1.5 }, "itemId"],
    [
      "a marker off the photo",
      { ...valid, marker: { id: 3, x: 101, y: 5 } },
      "marker.x",
    ],
    [
      "a marker without a place",
      { ...valid, marker: { id: 3, x: Number.NaN, y: 5 } },
      "marker.x",
    ],
  ])(
    "refuses %s with INVALID_INPUT, naming the field",
    (_case, value, field) => {
      expect(() => check(value as never)).toThrow(
        expect.objectContaining({
          code: "INVALID_INPUT",
          message: expect.stringContaining(`„${field}“ – `),
        }),
      )
    },
  )

  it("refuses something that isn't an object at all", () => {
    expect(() => check("drop table" as never)).toThrow(
      expect.objectContaining({ code: "INVALID_INPUT" }),
    )
  })

  it("explains in German", () => {
    expect(() => check({ ...valid, itemId: "7" } as never)).toThrow(
      "„itemId“ – Ungültige Eingabe: erwartet Zahl, erhalten string",
    )
  })
})
